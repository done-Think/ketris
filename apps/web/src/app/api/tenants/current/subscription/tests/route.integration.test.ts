import { randomUUID } from 'node:crypto'

import type { TenantStatus, UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { AsaasSubscriptionGateway } from '@server/platform/infrastructure/asaas-subscription-gateway'

import { POST as receiveWebhook } from '../../../../platform/webhooks/asaas/route'
import { POST as publish } from '../../../../properties/[id]/publish/route'
import { GET as listPlans } from '../../plans/route'
import { GET, POST } from '../route'

const webhookToken = 'test-webhook-token'
const pix = {
  paymentId: 'pay_1',
  value: 99.99,
  dueDate: '2026-12-17',
  encodedImage: 'img',
  payload: '000201',
  expirationDate: '2026-12-18 23:59:59',
}

const cardCheckout = {
  paymentId: 'pay_1',
  value: 99.99,
  dueDate: '2026-12-17',
  url: 'https://sandbox.asaas.com/i/pay_1',
}

describe('Ketris subscription (integration)', () => {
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

  let paymentId: string

  beforeEach(() => {
    paymentId = `pay_${randomUUID()}`
    vi.spyOn(AsaasSubscriptionGateway.prototype, 'createMonthlySubscription').mockImplementation(
      async () => ({ customerId: 'cus_1', subscriptionId: `sub_${randomUUID()}` }),
    )
    vi.spyOn(AsaasSubscriptionGateway.prototype, 'findOpenPix').mockResolvedValue(pix)
    vi.spyOn(AsaasSubscriptionGateway.prototype, 'isSubscriptionOpen').mockResolvedValue(true)
    vi.spyOn(AsaasSubscriptionGateway.prototype, 'updateSubscription').mockResolvedValue()
    vi.spyOn(AsaasSubscriptionGateway.prototype, 'findOpenCardCheckout').mockResolvedValue(
      cardCheckout,
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('publishes during the free trial without a subscription', async () => {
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
    const stored = await prisma.tenantSubscription.findUniqueOrThrow({
      where: { tenantId: account.tenantId },
    })
    await webhook({
      event: 'PAYMENT_RECEIVED',
      payment: { id: paymentId, subscription: stored.gatewaySubscriptionId },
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
    expect(AsaasSubscriptionGateway.prototype.createMonthlySubscription).not.toHaveBeenCalled()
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

    const state = await (await readSubscription(account.ownerToken)).json()
    const started = await subscribe(account.ownerToken)

    expect(state.subscription).toEqual({
      active: false,
      status: 'NONE',
      monthlyPrice: null,
      paymentAvailable: false,
    })
    expect(started.status).toBe(503)
    expect((await started.json()).error.code).toBe('PAYMENT_GATEWAY_UNAVAILABLE')
  })

  it('subscribes, activates by webhook and then publishes the same draft', async () => {
    enableAsaas()
    const account = await seedAccount()

    const first = await subscribe(account.ownerToken)
    const again = await subscribe(account.ownerToken)

    expect(first.status).toBe(200)
    const started = await first.json()
    expect(started).toEqual({
      subscription: {
        active: false,
        status: 'PENDING',
        monthlyPrice: 99.99,
        paymentAvailable: true,
      },
      pix,
      cardCheckout: null,
    })
    expect(again.status).toBe(200)
    expect(AsaasSubscriptionGateway.prototype.createMonthlySubscription).toHaveBeenCalledTimes(1)
    const stored = await prisma.tenantSubscription.findUniqueOrThrow({
      where: { tenantId: account.tenantId },
    })

    const paid = await webhook({
      id: 'evt_1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: paymentId, subscription: stored.gatewaySubscriptionId },
    })

    expect(paid.status).toBe(200)
    expect(
      await prisma.tenant.findUniqueOrThrow({ where: { id: account.tenantId } }),
    ).toMatchObject({ status: 'ACTIVE' })
    expect(
      await prisma.tenantStatusChange.findMany({ where: { tenantId: account.tenantId } }),
    ).toEqual([expect.objectContaining({ fromStatus: 'TRIAL', toStatus: 'ACTIVE' })])
    expect((await (await readSubscription(account.ownerToken)).json()).subscription).toMatchObject({
      active: true,
      status: 'ACTIVE',
    })
    expect(await statusOf(account.draftId)).toBe('DRAFT')
    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
    expect(await statusOf(account.draftId)).toBe('PUBLISHED')

    const resent = await webhook({
      id: 'evt_1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: paymentId, subscription: stored.gatewaySubscriptionId },
    })
    expect(resent.status).toBe(200)
    expect(await prisma.tenantStatusChange.count({ where: { tenantId: account.tenantId } })).toBe(1)
  })

  it('switches a pending Pix to the card page and activates when the card is confirmed', async () => {
    enableAsaas()
    const account = await seedAccount()
    await subscribe(account.ownerToken)

    const response = await subscribe(account.ownerToken, { paymentMethod: 'CREDIT_CARD' })

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ pix: null, cardCheckout })
    const stored = await prisma.tenantSubscription.findUniqueOrThrow({
      where: { tenantId: account.tenantId },
    })
    expect(AsaasSubscriptionGateway.prototype.updateSubscription).toHaveBeenCalledWith(
      stored.gatewaySubscriptionId,
      { paymentMethod: 'CREDIT_CARD', value: 99.99 },
    )
    await webhook({
      event: 'PAYMENT_CONFIRMED',
      payment: { id: paymentId, subscription: stored.gatewaySubscriptionId },
    })
    expect((await publishDraft(account.ownerToken, account.draftId)).status).toBe(200)
  })

  it.each([{}, { paymentMethod: 'BOLETO' }])(
    'returns 400 for an unknown payment method (%o)',
    async (body) => {
      enableAsaas()
      const account = await seedAccount()

      expect((await subscribe(account.ownerToken, body)).status).toBe(400)
      expect(AsaasSubscriptionGateway.prototype.createMonthlySubscription).not.toHaveBeenCalled()
    },
  )

  it('asks for the payer document before calling Asaas', async () => {
    enableAsaas()
    const account = await seedAccount('TRIAL', null)

    const response = await subscribe(account.ownerToken)

    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('SUBSCRIPTION_PAYER_INCOMPLETE')
    expect(AsaasSubscriptionGateway.prototype.createMonthlySubscription).not.toHaveBeenCalled()
  })

  it('lets only the owner see and start the subscription', async () => {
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

    const response = await webhook({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_contract' } })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ received: true })
  })
})
