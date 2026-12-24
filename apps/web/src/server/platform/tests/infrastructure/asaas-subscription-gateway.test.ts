import { describe, expect, it, vi } from 'vitest'

import { PaymentGatewayError } from '../../domain/errors'
import { AsaasSubscriptionGateway } from '../../infrastructure/asaas-subscription-gateway'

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
  return { fetcher, gateway: new AsaasSubscriptionGateway(config, fetcher) }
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

const subscriptionInput = {
  tenantId: 't1',
  payer: { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725' },
  value: 99.99,
  firstDueDate: '2026-12-17',
  description: 'Assinatura mensal do Ketris',
  paymentMethod: 'PIX' as const,
}

function payment(overrides: Record<string, unknown> = {}) {
  const id = overrides.id ?? 'pay_1'
  return {
    id,
    status: 'PENDING',
    value: 99.99,
    dueDate: '2026-12-17',
    invoiceUrl: `https://sandbox.asaas.com/i/${id}`,
    ...overrides,
  }
}

describe('AsaasSubscriptionGateway', () => {
  it('creates a monthly Pix subscription for a new customer', async () => {
    const { fetcher, gateway } = createGateway([
      json({ data: [] }),
      json({ id: 'cus_1' }),
      json({ data: [] }),
      json({ id: 'sub_1', status: 'ACTIVE' }),
    ])

    const created = await gateway.createMonthlySubscription(subscriptionInput)

    expect(created).toEqual({ customerId: 'cus_1', subscriptionId: 'sub_1' })
    expect(call(fetcher, 0).url).toBe(
      'https://api-sandbox.asaas.com/v3/customers?cpfCnpj=52998224725',
    )
    expect(call(fetcher, 0).headers.get('access_token')).toBe('test-key')
    expect(call(fetcher, 1)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/customers',
      method: 'POST',
      body: { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725' },
    })
    expect(call(fetcher, 2).url).toBe(
      'https://api-sandbox.asaas.com/v3/subscriptions?customer=cus_1',
    )
    expect(call(fetcher, 3)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/subscriptions',
      method: 'POST',
      body: {
        customer: 'cus_1',
        billingType: 'PIX',
        cycle: 'MONTHLY',
        value: 99.99,
        nextDueDate: '2026-12-17',
        description: 'Assinatura mensal do Ketris',
        externalReference: 't1',
      },
    })
  })

  it('reuses the customer with the same document', async () => {
    const { fetcher, gateway } = createGateway([
      json({ data: [{ id: 'cus_existing' }] }),
      json({ data: [] }),
      json({ id: 'sub_1' }),
    ])

    await gateway.createMonthlySubscription(subscriptionInput)

    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(call(fetcher, 2).body).toMatchObject({ customer: 'cus_existing' })
  })

  it('reuses the active subscription of the account instead of creating a second charge', async () => {
    const { fetcher, gateway } = createGateway([
      json({ data: [{ id: 'cus_1' }] }),
      json({
        data: [
          { id: 'sub_other', status: 'ACTIVE', externalReference: 'another-tenant' },
          { id: 'sub_old', status: 'INACTIVE', externalReference: 't1' },
          { id: 'sub_kept', status: 'ACTIVE', externalReference: 't1' },
        ],
      }),
      json({ id: 'sub_kept' }),
    ])

    const created = await gateway.createMonthlySubscription({
      ...subscriptionInput,
      paymentMethod: 'CREDIT_CARD',
    })

    expect(created).toEqual({ customerId: 'cus_1', subscriptionId: 'sub_kept' })
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(call(fetcher, 2)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/subscriptions/sub_kept',
      method: 'PUT',
      body: { billingType: 'CREDIT_CARD', value: 99.99 },
    })
  })

  it('creates a card subscription without sending any card data', async () => {
    const { fetcher, gateway } = createGateway([
      json({ data: [{ id: 'cus_1' }] }),
      json({ data: [] }),
      json({ id: 'sub_1' }),
    ])

    await gateway.createMonthlySubscription({ ...subscriptionInput, paymentMethod: 'CREDIT_CARD' })

    expect(call(fetcher, 2).body).toMatchObject({ billingType: 'CREDIT_CARD' })
    expect(call(fetcher, 2).body).not.toHaveProperty('creditCard')
  })

  it('changes the payment method and the value of the open payments too', async () => {
    const { fetcher, gateway } = createGateway([json({ id: 'sub_1' })])

    await gateway.updateSubscription('sub_1', { paymentMethod: 'PIX', value: 199.99 })

    expect(call(fetcher, 0)).toMatchObject({
      url: 'https://api-sandbox.asaas.com/v3/subscriptions/sub_1',
      method: 'PUT',
      body: { billingType: 'PIX', value: 199.99, updatePendingPayments: true },
    })
  })

  it.each([
    ['an active subscription', json({ id: 'sub_1', status: 'ACTIVE', deleted: false }), true],
    ['a deleted subscription', json({ id: 'sub_1', status: 'INACTIVE', deleted: true }), false],
    ['an unknown subscription', json({ errors: [] }, 404), false],
  ])('reads if %s is open', async (_label, response, open) => {
    const { gateway } = createGateway([response])

    await expect(gateway.isSubscriptionOpen('sub_1')).resolves.toBe(open)
  })

  it('does not treat a gateway failure as a deleted subscription', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 500)])

    await expect(gateway.isSubscriptionOpen('sub_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('returns the hosted card page of the oldest open payment', async () => {
    const { fetcher, gateway } = createGateway([
      json({
        data: [
          payment({ id: 'pay_next', dueDate: '2027-01-17' }),
          payment({ id: 'pay_open', status: 'OVERDUE' }),
        ],
      }),
    ])

    await expect(gateway.findOpenCardCheckout('sub_1')).resolves.toEqual({
      paymentId: 'pay_open',
      value: 99.99,
      dueDate: '2026-12-17',
      url: 'https://sandbox.asaas.com/i/pay_open',
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('returns no card page while the subscription has no open payment', async () => {
    const { gateway } = createGateway([json({ data: [payment({ status: 'CONFIRMED' })] })])

    await expect(gateway.findOpenCardCheckout('sub_1')).resolves.toBeNull()
  })

  it('refuses a payment page that is not https', async () => {
    const { gateway } = createGateway([
      json({ data: [payment({ invoiceUrl: 'javascript:alert(1)' })] }),
    ])

    await expect(gateway.findOpenCardCheckout('sub_1')).rejects.toThrow(PaymentGatewayError)
  })

  it('returns the Pix of the oldest open payment of the subscription', async () => {
    const { fetcher, gateway } = createGateway([
      json({
        data: [
          payment({ id: 'pay_paid', status: 'RECEIVED', dueDate: '2026-11-17' }),
          payment({ id: 'pay_next', dueDate: '2027-01-17' }),
          payment({ id: 'pay_open', status: 'OVERDUE' }),
        ],
      }),
      json({ encodedImage: 'img', payload: '000201', expirationDate: '2026-12-18 23:59:59' }),
    ])

    const pix = await gateway.findOpenPix('sub_1')

    expect(call(fetcher, 0).url).toBe(
      'https://api-sandbox.asaas.com/v3/subscriptions/sub_1/payments',
    )
    expect(call(fetcher, 1).url).toBe(
      'https://api-sandbox.asaas.com/v3/payments/pay_open/pixQrCode',
    )
    expect(pix).toEqual({
      paymentId: 'pay_open',
      value: 99.99,
      dueDate: '2026-12-17',
      encodedImage: 'img',
      payload: '000201',
      expirationDate: '2026-12-18 23:59:59',
    })
  })

  it('returns no Pix while the subscription has no open payment', async () => {
    const { fetcher, gateway } = createGateway([json({ data: [] })])

    await expect(gateway.findOpenPix('sub_1')).resolves.toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('wraps an error answer of the gateway', async () => {
    const { gateway } = createGateway([json({ errors: [] }, 400)])

    await expect(gateway.findOpenPix('sub_1')).rejects.toThrow(PaymentGatewayError)
  })
})
