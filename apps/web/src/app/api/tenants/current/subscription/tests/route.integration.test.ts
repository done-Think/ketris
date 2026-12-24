import { randomUUID } from 'node:crypto'

import type { TenantStatus, UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { addMonthOnAnchor, platformToday } from '@server/platform/domain/prepaid-access'
import { AsaasAccessPaymentGateway } from '@server/platform/infrastructure/asaas-access-payment-gateway'

import { POST as receiveWebhook } from '../../../../platform/webhooks/asaas/route'
import { POST as publish } from '../../../../properties/[id]/publish/route'
import { GET as listPlans } from '../../plans/route'
import { GET, POST } from '../route'

const webhookToken = 'test-webhook-token'
const pix = {
  paymentId: 'pay_pix',
  value: 99.99,
  dueDate: '2026-12-17',
  encodedImage: 'img',
  payload: '000201',
  expirationDate: '2026-12-18 23:59:59',
}

const cardCheckout = {
  paymentId: 'pay_card',
  value: 99.99,
  dueDate: '2026-12-17',
  url: 'https://sandbox.asaas.com/i/pay_1',
}

describe('Ketris prepaid monthly access (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  function enableAsaas() {
    vi.stubEnv('ASAAS_ENABLED', 'true')
    vi.stubEnv('ASAAS_API_URL', 'https://api-sandbox.asaas.com')
    vi.stubEnv('ASAAS_API_KEY', 'test-key')
    vi.stubEnv('ASAAS_WEBHOOK_TOKEN', webhookToken)
  }

  async function seedAccount(
    status: TenantStatus = 'TRIAL',
    cpf: string | null = '52998224725',
    trialEndsAt: Date | null = null,
    billingExempt = false,
  ) {
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Corretora Teste',
        slug: `subscription-${randomUUID()}`,
        accountType: 'BROKER',
        status,
        trialEndsAt,
        billingExempt,
      },
    })
    tenantIds.push(tenant.id)
    const token = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@subscription.test`,
          passwordHash: 'hash-fake',
          role,
          cpf: role === 'OWNER' ? cpf : null,
        },
      })
      return {
        userId: user.id,
        token: await tokenService.sign({
          id: user.id,
          tenantId: user.tenantId,
          name: user.name,
          email: user.email,
          role: user.role,
          active: user.active,
          membershipApprovedAt: user.membershipApprovedAt,
        }),
      }
    }
    const owner = await token('OWNER')
    const draft = await prisma.property.create({
      data: {
        tenantId: tenant.id,
        responsibleId: owner.userId,
        title: 'Casa pronta',
        purpose: 'RENT',
        type: 'HOUSE',
        price: 2000,
        status: 'DRAFT',
        address: {
          create: {
            street: 'Rua das Flores',
            number: '10',
            neighborhood: 'Centro',
            city: 'Curitiba',
            state: 'PR',
            zipCode: '80000000',
          },
        },
        media: { create: { url: 'https://example.test/casa.png', type: 'PHOTO', position: 0 } },
      },
    })

    return { tenantId: tenant.id, ownerToken: owner.token, token, draftId: draft.id }
  }

  const authorized = (url: string, token: string, method = 'GET') =>
    new NextRequest(url, { method, headers: { authorization: `Bearer ${token}` } })

  const readSubscription = (token: string) =>
    GET(authorized('http://localhost/api/tenants/current/subscription', token))

  const subscribe = (token: string, body: unknown = { paymentMethod: 'PIX' }) =>
    POST(
      new NextRequest('http://localhost/api/tenants/current/subscription', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
      }),
    )

  const publishDraft = (token: string, id: string) =>
    publish(authorized(`http://localhost/api/properties/${id}/publish`, token, 'POST'), {
      params: Promise.resolve({ id }),
    })

  const webhook = (body: unknown, token = webhookToken) =>
    receiveWebhook(
      new NextRequest('http://localhost/api/platform/webhooks/asaas', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'asaas-access-token': token },
      }),
    )

  const statusOf = async (propertyId: string) =>
    (await prisma.property.findUniqueOrThrow({ where: { id: propertyId } })).status

  const storedPayment = (tenantId: string) =>
    prisma.tenantAccessPayment.findFirstOrThrow({ where: { tenantId } })

  const tenantOf = (tenantId: string) =>
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })

  const dayAfterMonths = (months: number) => {
    const today = platformToday(new Date())
    return addMonthOnAnchor(
      months === 1 ? today : addMonthOnAnchor(today, today.getUTCDate()),
      today.getUTCDate(),
    )
  }

  beforeEach(() => {
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'findOrCreateCustomer').mockResolvedValue('cus_1')
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'createPayment').mockImplementation(
      async ({ value, dueDate }) => ({
        paymentId: `pay_${randomUUID()}`,
        value,
        dueDate,
        url: cardCheckout.url,
      }),
    )
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'paymentState').mockResolvedValue({
      state: 'OPEN',
      paidAt: null,
      paymentMethod: null,
    })
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'switchToPix').mockResolvedValue(pix)
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'setBillingType').mockResolvedValue(cardCheckout)
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'cancelPayment').mockResolvedValue()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('publishes during the free trial without a payment', async () => {
    const account = await seedAccount('TRIAL', undefined, new Date(Date.now() + 60 * 60 * 1000))

    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')
  })

  it('blocks an expired trial until the webhook confirms the payment', async () => {
    enableAsaas()
    const account = await seedAccount('TRIAL', undefined, new Date(Date.now() - 1000))

    const blocked = await publishDraft(account.ownerToken, account.draftId)

    expect(blocked.status).toBe(409)
    expect((await blocked.json()).error.code).toBe('TRIAL_EXPIRED')
    expect(await statusOf(account.draftId)).toBe('DRAFT')

    expect((await subscribe(account.ownerToken)).status).toBe(200)
    const stored = await storedPayment(account.tenantId)
    await webhook({
      event: 'PAYMENT_RECEIVED',
      payment: { id: stored.gatewayPaymentId, billingType: 'PIX' },
    })

    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')
  })

  it('lets a billing-exempt account publish after the trial and never charges it', async () => {
    enableAsaas()
    const account = await seedAccount('TRIAL', undefined, new Date(Date.now() - 1000), true)

    const started = await subscribe(account.ownerToken)

    expect(started.status).toBe(409)
    expect((await started.json()).error.code).toBe('SUBSCRIPTION_BILLING_EXEMPT')
    expect(AsaasAccessPaymentGateway.prototype.createPayment).not.toHaveBeenCalled()
    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')
  })

  it('still publishes for an active account', async () => {
    const account = await seedAccount('ACTIVE')

    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')
  })

  it('lists the stored plans with the plan of the account type', async () => {
    const account = await seedAccount()

    const response = await listPlans(
      authorized('http://localhost/api/tenants/current/plans', account.ownerToken),
    )

    expect(response.status).toBe(200)
    const { plans } = await response.json()
    expect(plans.map((plan: { accountType: string }) => plan.accountType)).toEqual([
      'INDIVIDUAL',
      'BROKER',
      'AGENCY',
    ])
    expect(plans.find((plan: { current: boolean }) => plan.current).accountType).toBe('BROKER')
  })

  it('reports the payment as unavailable while Asaas is off', async () => {
    const account = await seedAccount()

    const response = await readSubscription(account.ownerToken)
    const started = await subscribe(account.ownerToken)

    expect(response.status).toBe(200)
    expect((await response.json()).accessPlan).toEqual({
      accessUntil: null,
      hasAccess: true,
      billingExempt: false,
      monthlyPrice: 99.99,
      paymentAvailable: false,
      pendingPaymentId: null,
      pendingValue: null,
      pendingDueDate: null,
    })
    expect(started.status).toBe(503)
    expect((await started.json()).error.code).toBe('PAYMENT_GATEWAY_UNAVAILABLE')
  })

  it('shows no access for an active account whose access expired', async () => {
    const account = await seedAccount('ACTIVE')
    await prisma.tenant.update({
      where: { id: account.tenantId },
      data: { accessUntil: new Date('2026-01-10T00:00:00.000Z') },
    })

    const { accessPlan } = await (await readSubscription(account.ownerToken)).json()

    expect(accessPlan).toMatchObject({ accessUntil: '2026-01-10', hasAccess: false })
  })

  it('pays one month, extends the access by webhook and then publishes the same draft', async () => {
    enableAsaas()
    const account = await seedAccount()

    const first = await subscribe(account.ownerToken)
    const again = await subscribe(account.ownerToken)

    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ pix, cardCheckout: null })
    expect(again.status).toBe(200)
    expect(AsaasAccessPaymentGateway.prototype.createPayment).toHaveBeenCalledTimes(1)
    expect(AsaasAccessPaymentGateway.prototype.createPayment).toHaveBeenCalledWith({
      customerId: 'cus_1',
      value: 99.99,
      dueDate: platformToday(new Date()).toISOString().slice(0, 10),
      tenantId: account.tenantId,
    })
    const stored = await storedPayment(account.tenantId)
    expect(stored).toMatchObject({
      status: 'PENDING',
      gatewayCustomerId: 'cus_1',
      dueDate: platformToday(new Date()),
    })
    expect((await (await readSubscription(account.ownerToken)).json()).accessPlan).toMatchObject({
      pendingPaymentId: stored.gatewayPaymentId,
      pendingValue: 99.99,
      pendingDueDate: platformToday(new Date()).toISOString().slice(0, 10),
      paymentAvailable: true,
    })

    const paid = await webhook({
      id: 'evt_1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: stored.gatewayPaymentId, billingType: 'PIX' },
    })

    expect(paid.status).toBe(200)
    const accessUntil = dayAfterMonths(1)
    expect(await tenantOf(account.tenantId)).toMatchObject({ status: 'ACTIVE', accessUntil })
    expect(await storedPayment(account.tenantId)).toMatchObject({
      status: 'PAID',
      paymentMethod: 'PIX',
    })
    expect(
      await prisma.tenantStatusChange.findMany({ where: { tenantId: account.tenantId } }),
    ).toEqual([expect.objectContaining({ fromStatus: 'TRIAL', toStatus: 'ACTIVE' })])
    expect((await (await readSubscription(account.ownerToken)).json()).accessPlan).toMatchObject({
      accessUntil: accessUntil.toISOString().slice(0, 10),
      hasAccess: true,
      pendingPaymentId: null,
    })
    expect(await statusOf(account.draftId)).toBe('DRAFT')
    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')
  })

  it('extends the access by one month only when the payment is delivered again', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)
    const { gatewayPaymentId } = await storedPayment(account.tenantId)

    await webhook({ event: 'PAYMENT_CONFIRMED', payment: { id: gatewayPaymentId } })
    const resent = await webhook({ event: 'PAYMENT_CONFIRMED', payment: { id: gatewayPaymentId } })
    const received = await webhook({ event: 'PAYMENT_RECEIVED', payment: { id: gatewayPaymentId } })

    expect(resent.status).toBe(200)
    expect(received.status).toBe(200)
    expect((await tenantOf(account.tenantId)).accessUntil).toEqual(dayAfterMonths(1))
    expect(await prisma.tenantStatusChange.count({ where: { tenantId: account.tenantId } })).toBe(1)
  })

  it('adds a second month when the owner pays again while access is valid', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)
    const first = await storedPayment(account.tenantId)
    await webhook({ event: 'PAYMENT_RECEIVED', payment: { id: first.gatewayPaymentId } })

    expect((await subscribe(account.ownerToken)).status).toBe(200)
    const second = await prisma.tenantAccessPayment.findFirstOrThrow({
      where: { tenantId: account.tenantId, status: 'PENDING' },
    })
    await webhook({ event: 'PAYMENT_RECEIVED', payment: { id: second.gatewayPaymentId } })

    expect((await tenantOf(account.tenantId)).accessUntil).toEqual(dayAfterMonths(2))
  })

  it('keeps the contract day when the charge was paid on time but the webhook is late', async () => {
    enableAsaas()
    const account = await seedAccount('ACTIVE')
    const today = platformToday(new Date())
    const accessUntil = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000)
    const paidAt = new Date(today.getTime() - 4 * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000)
    await prisma.tenant.update({
      where: { id: account.tenantId },
      data: { accessUntil, accessAnchorDay: accessUntil.getUTCDate() },
    })
    await subscribe(account.ownerToken)
    vi.mocked(AsaasAccessPaymentGateway.prototype.paymentState).mockResolvedValue({
      state: 'PAID',
      paidAt,
      paymentMethod: 'PIX',
    })

    const response = await subscribe(account.ownerToken)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ pix: null, cardCheckout: null })
    expect(await storedPayment(account.tenantId)).toMatchObject({
      status: 'PAID',
      paidAt,
      paymentMethod: 'PIX',
    })
    expect((await tenantOf(account.tenantId)).accessUntil).toEqual(
      addMonthOnAnchor(accessUntil, accessUntil.getUTCDate()),
    )
  })

  it('keeps one pending charge when the owner clicks twice at the same time', async () => {
    enableAsaas()
    const account = await seedAccount()

    const responses = await Promise.all([
      subscribe(account.ownerToken),
      subscribe(account.ownerToken),
    ])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
    expect(
      await prisma.tenantAccessPayment.count({
        where: { tenantId: account.tenantId, status: 'PENDING' },
      }),
    ).toBe(1)
    const created = vi.mocked(AsaasAccessPaymentGateway.prototype.createPayment).mock.calls.length
    expect(vi.mocked(AsaasAccessPaymentGateway.prototype.cancelPayment).mock.calls.length).toBe(
      created - 1,
    )
  })

  it('switches a pending Pix to the card page with the same charge', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)

    const response = await subscribe(account.ownerToken, { paymentMethod: 'CREDIT_CARD' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ pix: null, cardCheckout })
    const stored = await storedPayment(account.tenantId)
    expect(AsaasAccessPaymentGateway.prototype.createPayment).toHaveBeenCalledTimes(1)
    expect(AsaasAccessPaymentGateway.prototype.setBillingType).toHaveBeenLastCalledWith(
      stored.gatewayPaymentId,
      'CREDIT_CARD',
    )
  })

  it('replaces the pending charge when the plan price changed', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)
    const old = await storedPayment(account.tenantId)
    await prisma.tenantAccessPayment.update({
      where: { gatewayPaymentId: old.gatewayPaymentId },
      data: { value: 79.99 },
    })

    expect((await subscribe(account.ownerToken)).status).toBe(200)

    expect(AsaasAccessPaymentGateway.prototype.cancelPayment).toHaveBeenCalledWith(
      old.gatewayPaymentId,
    )
    const payments = await prisma.tenantAccessPayment.findMany({
      where: { tenantId: account.tenantId },
      orderBy: { createdAt: 'asc' },
    })
    expect(payments.map((payment) => payment.status)).toEqual(['CANCELED', 'PENDING'])
    expect(payments[1]?.value.toNumber()).toBe(99.99)
  })

  it.each([{}, { paymentMethod: 'BOLETO' }])(
    'returns 400 for an unknown payment method (%o)',
    async (body) => {
      enableAsaas()
      const account = await seedAccount()

      expect((await subscribe(account.ownerToken, body)).status).toBe(400)
      expect(AsaasAccessPaymentGateway.prototype.createPayment).not.toHaveBeenCalled()
    },
  )

  it('asks for the payer document before calling Asaas', async () => {
    enableAsaas()
    const account = await seedAccount('TRIAL', null)

    const response = await subscribe(account.ownerToken)

    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('SUBSCRIPTION_PAYER_INCOMPLETE')
    expect(AsaasAccessPaymentGateway.prototype.findOrCreateCustomer).not.toHaveBeenCalled()
    expect(AsaasAccessPaymentGateway.prototype.createPayment).not.toHaveBeenCalled()
  })

  it('lets only the owner see and start the payment', async () => {
    enableAsaas()
    const account = await seedAccount()
    const agent = await account.token('AGENT')

    expect((await readSubscription(agent.token)).status).toBe(403)
    expect((await subscribe(agent.token)).status).toBe(403)
  })

  it('refuses a webhook with a wrong token', async () => {
    enableAsaas()

    const response = await webhook({ event: 'PAYMENT_RECEIVED' }, 'wrong-token')

    expect(response.status).toBe(401)
  })

  it('accepts a contract charge payment without changing any account', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)

    const response = await webhook({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_contract' } })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ received: true })
    expect(await tenantOf(account.tenantId)).toMatchObject({ status: 'TRIAL', accessUntil: null })
    expect(await storedPayment(account.tenantId)).toMatchObject({ status: 'PENDING' })
  })

  it('ignores other events for a stored charge', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)
    const { gatewayPaymentId } = await storedPayment(account.tenantId)

    const response = await webhook({ event: 'PAYMENT_OVERDUE', payment: { id: gatewayPaymentId } })

    expect(response.status).toBe(200)
    expect(await tenantOf(account.tenantId)).toMatchObject({ status: 'TRIAL', accessUntil: null })
  })
})
