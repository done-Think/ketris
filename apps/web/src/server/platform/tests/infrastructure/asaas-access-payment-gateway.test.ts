import { describe, expect, it, vi } from 'vitest'

import { AccessPaymentChangedError, PaymentGatewayError } from '../../domain/errors'
import { AsaasAccessPaymentGateway } from '../../infrastructure/asaas-access-payment-gateway'

const config = () => ({
  apiUrl: 'https://api-sandbox.asaas.com',
  apiKey: 'test-key',
  webhookToken: 'test-token',
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

function createGateway(responses: Response[]) {
  const fetcher = vi.fn<typeof fetch>()
  for (const response of responses) fetcher.mockResolvedValueOnce(response)
  const failures = { report: vi.fn() }
  return { fetcher, failures, gateway: new AsaasAccessPaymentGateway(config, failures, fetcher) }
}

function call(fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index: number) {
  const [url, init] = fetcher.mock.calls[index] ?? []
  return {
    url: String(url),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }
}

const payer = { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725', locale: null }

function payment(overrides: Record<string, unknown> = {}) {
  const id = overrides.id ?? 'pay_1'
  return {
    id,
    status: 'PENDING',
    value: 99.99,
    dueDate: '2026-12-23',
    invoiceUrl: `https://sandbox.asaas.com/i/${id}`,
    ...overrides,
  }
}

describe('AsaasAccessPaymentGateway', () => {
  it('creates a one-off payment with PIX billing type', async () => {
    const { fetcher, gateway } = createGateway([json(payment())])

    const created = await gateway.createPayment({
      customerId: 'cus_1',
      value: 99.99,
      dueDate: '2026-12-23',
      tenantId: 't1',
    })

    expect(created).toEqual({
      paymentId: 'pay_1',
      value: 99.99,
      dueDate: '2026-12-23',
      url: 'https://sandbox.asaas.com/i/pay_1',
    })
    expect(call(fetcher, 0)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/payments',
      method: 'POST',
      body: {
        customer: 'cus_1',
        billingType: 'PIX',
        value: 99.99,
        dueDate: '2026-12-23',
        description: 'Ketris - 1 mês de acesso',
        externalReference: 't1',
      },
    })
    expect(call(fetcher, 0).headers.get('access_token')).toBe('test-key')
  })

  it('creates the customer when the document is new', async () => {
    const { fetcher, gateway } = createGateway([json({ data: [] }), json({ id: 'cus_1' })])

    await expect(gateway.findOrCreateCustomer(payer)).resolves.toBe('cus_1')

    expect(call(fetcher, 0).url).toBe(
      'https://api-sandbox.asaas.com/v3/customers?cpfCnpj=52998224725',
    )
    expect(call(fetcher, 1)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/customers',
      method: 'POST',
      body: { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725' },
    })
  })

  it('creates customers with notifications disabled', async () => {
    const { fetcher, gateway } = createGateway([json({ data: [] }), json({ id: 'cus_1' })])

    await gateway.findOrCreateCustomer(payer)

    expect(call(fetcher, 1).body).toEqual({
      name: 'Conta A',
      email: 'dono@conta-a.com',
      cpfCnpj: '52998224725',
      notificationDisabled: true,
    })
  })

  it('creates the payment with the given due date', async () => {
    const { fetcher, gateway } = createGateway([json(payment({ dueDate: '2027-04-10' }))])

    const created = await gateway.createPayment({
      customerId: 'cus_1',
      value: 99.99,
      dueDate: '2027-04-10',
      tenantId: 't1',
    })

    expect(call(fetcher, 0).body).toMatchObject({ dueDate: '2027-04-10' })
    expect(created.dueDate).toBe('2027-04-10')
  })

  it('reuses the customer with the same document and turns off its notifications', async () => {
    const { fetcher, gateway } = createGateway([
      json({ data: [{ id: 'cus_existing' }] }),
      json({ id: 'cus_existing' }),
    ])

    await expect(gateway.findOrCreateCustomer(payer)).resolves.toBe('cus_existing')
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(call(fetcher, 1)).toEqual(
      expect.objectContaining({
        url: 'https://api-sandbox.asaas.com/v3/customers/cus_existing',
        method: 'PUT',
        body: { notificationDisabled: true },
      }),
    )
  })

  it('turns off the notifications of the stored customer', async () => {
    const { fetcher, gateway } = createGateway([json({ id: 'cus_stored' })])

    await expect(gateway.findOrCreateCustomer(payer, 'cus_stored')).resolves.toBe('cus_stored')
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(call(fetcher, 0)).toEqual(
      expect.objectContaining({
        url: 'https://api-sandbox.asaas.com/v3/customers/cus_stored',
        method: 'PUT',
        body: { notificationDisabled: true },
      }),
    )
  })

  it.each([
    ['refuses', () => json({ errors: [] }, 500)],
    ['times out', () => Promise.reject(new Error('offline'))],
  ])(
    'keeps the stored customer and reports when Asaas %s to turn off its notifications',
    async (_label, failure) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockImplementationOnce(failure as () => Promise<Response>)
      const failures = { report: vi.fn() }
      const gateway = new AsaasAccessPaymentGateway(config, failures, fetcher)

      await expect(gateway.findOrCreateCustomer(payer, 'cus_stored')).resolves.toBe('cus_stored')
      expect(failures.report).toHaveBeenCalledWith({
        module: 'platform',
        operation: 'asaas_disable_notifications',
        level: 'warning',
        error: expect.any(PaymentGatewayError),
      })
    },
  )

  it('keeps the customer found by document when Asaas refuses to turn off its notifications', async () => {
    const { failures, gateway } = createGateway([
      json({ data: [{ id: 'cus_existing' }] }),
      json({ errors: [] }, 400),
    ])

    await expect(gateway.findOrCreateCustomer(payer)).resolves.toBe('cus_existing')
    expect(failures.report).toHaveBeenCalledTimes(1)
  })

  it('changes the same charge to card and returns its checkout', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment({ billingType: 'PIX', dueDate: '2027-04-10' })),
      json(payment({ billingType: 'CREDIT_CARD', dueDate: '2027-04-10' })),
    ])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).resolves.toEqual({
      paymentId: 'pay_1',
      value: 99.99,
      dueDate: '2027-04-10',
      url: 'https://sandbox.asaas.com/i/pay_1',
    })
    expect(call(fetcher, 0)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/payments/pay_1',
      method: 'GET',
    })
    expect(call(fetcher, 1)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/payments/pay_1',
      method: 'PUT',
      body: { billingType: 'CREDIT_CARD', value: 99.99, dueDate: '2027-04-10' },
    })
  })

  it('changes a card charge back to Pix', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment({ billingType: 'CREDIT_CARD' })),
      json(payment({ billingType: 'PIX' })),
    ])

    await gateway.setBillingType('pay_1', 'PIX')

    expect(call(fetcher, 1)).toMatchObject({ method: 'PUT', body: { billingType: 'PIX' } })
  })

  it('does not change a charge that already has the billing type', async () => {
    const { fetcher, gateway } = createGateway([json(payment({ billingType: 'PIX' }))])

    await gateway.setBillingType('pay_1', 'PIX')

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('fails when Asaas refuses to change the billing type', async () => {
    const { gateway } = createGateway([
      json(payment({ billingType: 'PIX' })),
      json({ errors: [] }, 400),
    ])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
      PaymentGatewayError,
    )
  })

  it('refuses a payer without document', async () => {
    const { fetcher, gateway } = createGateway([])

    await expect(gateway.findOrCreateCustomer({ ...payer, cpfCnpj: null })).rejects.toThrow(
      PaymentGatewayError,
    )
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refuses a payment page that is not https', async () => {
    const { gateway } = createGateway([
      json(payment({ billingType: 'CREDIT_CARD', invoiceUrl: 'javascript:alert(1)' })),
    ])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
      PaymentGatewayError,
    )
  })

  it('switchToPix reads the Pix charge once and merges payment and QR code', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment({ billingType: 'PIX' })),
      json({ encodedImage: 'img', payload: '000201', expirationDate: '2026-12-24 23:59:59' }),
    ])

    await expect(gateway.switchToPix('pay_1')).resolves.toEqual({
      paymentId: 'pay_1',
      value: 99.99,
      dueDate: '2026-12-23',
      encodedImage: 'img',
      payload: '000201',
      expirationDate: '2026-12-24 23:59:59',
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(call(fetcher, 0)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/payments/pay_1',
      method: 'GET',
    })
    expect(call(fetcher, 1).url).toBe('https://api-sandbox.asaas.com/v3/payments/pay_1/pixQrCode')
  })

  it('switchToPix changes a card charge back to Pix before reading the QR code', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment({ billingType: 'CREDIT_CARD' })),
      json(payment({ billingType: 'PIX', dueDate: '2027-04-10' })),
      json({ encodedImage: 'img', payload: '000201', expirationDate: '2026-12-24 23:59:59' }),
    ])

    await expect(gateway.switchToPix('pay_1')).resolves.toMatchObject({
      paymentId: 'pay_1',
      dueDate: '2027-04-10',
    })
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(call(fetcher, 1)).toMatchObject({ method: 'PUT', body: { billingType: 'PIX' } })
    expect(call(fetcher, 2).url).toBe('https://api-sandbox.asaas.com/v3/payments/pay_1/pixQrCode')
  })

  it.each(['RECEIVED', 'CONFIRMED', 'OVERDUE', 'AWAITING_RISK_ANALYSIS'])(
    'refuses to change the billing type of a %s charge',
    async (status) => {
      const { fetcher, gateway } = createGateway([
        json(payment({ status, billingType: 'PIX' })),
        json(payment({ status, billingType: 'PIX' })),
      ])

      await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
        AccessPaymentChangedError,
      )
      await expect(gateway.switchToPix('pay_1')).rejects.toThrow(AccessPaymentChangedError)
      expect(fetcher).toHaveBeenCalledTimes(2)
      expect(fetcher.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true)
    },
  )

  it('refuses to change the billing type of a deleted charge', async () => {
    const { fetcher, gateway } = createGateway([json(payment({ deleted: true }))])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
      AccessPaymentChangedError,
    )
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('reports a changed charge when it is removed before the billing type is read', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 404)])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
      AccessPaymentChangedError,
    )
  })

  it('reports a changed charge when it is removed before the billing type changes', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment({ billingType: 'PIX' })),
      json({ errors: [] }, 404),
    ])

    await expect(gateway.setBillingType('pay_1', 'CREDIT_CARD')).rejects.toThrow(
      AccessPaymentChangedError,
    )
    expect(call(fetcher, 1).method).toBe('PUT')
  })

  it.each([
    ['PENDING', 'OPEN'],
    ['RECEIVED', 'PAID'],
    ['CONFIRMED', 'PAID'],
    ['RECEIVED_IN_CASH', 'PAID'],
    ['AWAITING_RISK_ANALYSIS', 'IN_ANALYSIS'],
    ['OVERDUE', 'CLOSED'],
    ['REFUNDED', 'CLOSED'],
  ])('paymentState for %s is %s', async (status, state) => {
    const { gateway } = createGateway([json(payment({ status }))])

    await expect(gateway.paymentState('pay_1')).resolves.toEqual(expect.objectContaining({ state }))
  })

  it('paymentState returns the Asaas payment date and billing type of a paid charge', async () => {
    const { gateway } = createGateway([
      json(
        payment({
          status: 'RECEIVED',
          billingType: 'PIX',
          clientPaymentDate: null,
          paymentDate: '2027-03-08',
          confirmedDate: '2027-03-09',
        }),
      ),
    ])

    await expect(gateway.paymentState('pay_1')).resolves.toEqual({
      state: 'PAID',
      paidAt: new Date('2027-03-08T12:00:00.000Z'),
      paymentMethod: 'PIX',
    })
  })

  it('paymentState has no payment date for an open charge', async () => {
    const { gateway } = createGateway([json(payment({ billingType: 'UNDEFINED' }))])

    await expect(gateway.paymentState('pay_1')).resolves.toEqual({
      state: 'OPEN',
      paidAt: null,
      paymentMethod: 'UNDEFINED',
    })
  })

  it('paymentState is CLOSED for a deleted payment', async () => {
    const { gateway } = createGateway([json(payment({ deleted: true }))])

    await expect(gateway.paymentState('pay_1')).resolves.toEqual({
      state: 'CLOSED',
      paidAt: null,
      paymentMethod: null,
    })
  })

  it('paymentState is CLOSED for an unknown payment', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 404)])

    await expect(gateway.paymentState('pay_1')).resolves.toEqual({
      state: 'CLOSED',
      paidAt: null,
      paymentMethod: null,
    })
  })

  it('paymentState fails when Asaas answers with an error', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 500)])

    await expect(gateway.paymentState('pay_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('cancelPayment calls DELETE', async () => {
    const { fetcher, gateway } = createGateway([json({ deleted: true, id: 'pay_1' })])

    await gateway.cancelPayment('pay_1')

    expect(call(fetcher, 0)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/payments/pay_1',
      method: 'DELETE',
    })
  })

  it('cancelPayment ignores an unknown payment', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 404)])

    await expect(gateway.cancelPayment('pay_1')).resolves.toBeUndefined()
  })

  it('cancelPayment throws when the gateway refuses', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 400)])

    await expect(gateway.cancelPayment('pay_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('throws PaymentGatewayError on 4xx', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 400)])

    await expect(gateway.setBillingType('pay_1', 'PIX')).rejects.toThrow(PaymentGatewayError)
  })

  it('throws PaymentGatewayError when the request fails', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('offline'))
    const gateway = new AsaasAccessPaymentGateway(config, { report: vi.fn() }, fetcher)

    await expect(gateway.cancelPayment('pay_1')).rejects.toThrow(PaymentGatewayError)
  })
})
