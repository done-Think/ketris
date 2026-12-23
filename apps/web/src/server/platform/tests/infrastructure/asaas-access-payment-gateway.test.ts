import { describe, expect, it, vi } from 'vitest'

import { PaymentGatewayError } from '../../domain/errors'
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
  return { fetcher, gateway: new AsaasAccessPaymentGateway(config, fetcher) }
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

const payer = { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725' }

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
  it('creates a one-off payment with UNDEFINED billing type', async () => {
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
        billingType: 'UNDEFINED',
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

  it('reuses the customer with the same document', async () => {
    const { fetcher, gateway } = createGateway([json({ data: [{ id: 'cus_existing' }] })])

    await expect(gateway.findOrCreateCustomer(payer)).resolves.toBe('cus_existing')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('refuses a payer without document', async () => {
    const { fetcher, gateway } = createGateway([])

    await expect(gateway.findOrCreateCustomer({ ...payer, cpfCnpj: null })).rejects.toThrow(
      PaymentGatewayError,
    )
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('getCheckout returns invoiceUrl', async () => {
    const { fetcher, gateway } = createGateway([json(payment())])

    await expect(gateway.getCheckout('pay_1')).resolves.toEqual({
      paymentId: 'pay_1',
      value: 99.99,
      dueDate: '2026-12-23',
      url: 'https://sandbox.asaas.com/i/pay_1',
    })
    expect(call(fetcher, 0).url).toBe('https://api-sandbox.asaas.com/v3/payments/pay_1')
  })

  it('refuses a payment page that is not https', async () => {
    const { gateway } = createGateway([json(payment({ invoiceUrl: 'javascript:alert(1)' }))])

    await expect(gateway.getCheckout('pay_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('getPix merges payment and QR code', async () => {
    const { fetcher, gateway } = createGateway([
      json(payment()),
      json({ encodedImage: 'img', payload: '000201', expirationDate: '2026-12-24 23:59:59' }),
    ])

    await expect(gateway.getPix('pay_1')).resolves.toEqual({
      paymentId: 'pay_1',
      value: 99.99,
      dueDate: '2026-12-23',
      encodedImage: 'img',
      payload: '000201',
      expirationDate: '2026-12-24 23:59:59',
    })
    expect(call(fetcher, 1).url).toBe('https://api-sandbox.asaas.com/v3/payments/pay_1/pixQrCode')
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

    await expect(gateway.getCheckout('pay_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('throws PaymentGatewayError when the request fails', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('offline'))
    const gateway = new AsaasAccessPaymentGateway(config, fetcher)

    await expect(gateway.cancelPayment('pay_1')).rejects.toThrow(PaymentGatewayError)
  })
})
