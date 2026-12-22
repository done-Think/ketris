import { describe, expect, it, vi } from 'vitest'

import { StartTenantSubscriptionUseCase } from '../../../application/use-cases/start-tenant-subscription.use-case'
import {
  PaymentGatewayUnavailableError,
  SubscriptionAlreadyActiveError,
  SubscriptionBillingExemptError,
  SubscriptionPayerIncompleteError,
} from '../../../domain/errors'
import {
  createGateway,
  createPlans,
  createSubscriptions,
  createTenants,
  openCardCheckout,
  openPix,
  payer,
  pendingSubscription,
  subscriptionTenant,
} from '../../fixtures/tenant-subscription'

const owner = { actorTenantId: 't1', actorRole: 'OWNER' as const, paymentMethod: 'PIX' as const }
const ownerWithCard = { ...owner, paymentMethod: 'CREDIT_CARD' as const }
const agent = { ...owner, actorRole: 'AGENT' as const }
const now = () => new Date('2026-12-18T01:00:00.000Z')

describe('StartTenantSubscriptionUseCase', () => {
  function startUseCase({
    tenant = subscriptionTenant('TRIAL', 'BROKER'),
    subscriptions = createSubscriptions(),
    gateway = createGateway(),
    paymentAvailable = true,
  } = {}) {
    return {
      subscriptions,
      gateway,
      useCase: new StartTenantSubscriptionUseCase(
        createTenants(tenant),
        createPlans(),
        subscriptions,
        gateway,
        () => paymentAvailable,
        now,
      ),
    }
  }

  it('creates a monthly Pix subscription with the stored price of the account plan', async () => {
    const { useCase, gateway, subscriptions } = startUseCase()

    const result = await useCase.execute(owner)

    expect(gateway.createMonthlySubscription).toHaveBeenCalledWith({
      tenantId: 't1',
      payer: { name: 'Conta A', email: 'dono@conta-a.com', cpfCnpj: '52998224725' },
      value: 99.99,
      firstDueDate: '2026-12-17',
      description: expect.any(String),
      paymentMethod: 'PIX',
    })
    expect(subscriptions.create).toHaveBeenCalledWith({
      tenantId: 't1',
      accountType: 'BROKER',
      monthlyPrice: 99.99,
      gatewayCustomerId: 'cus_1',
      gatewaySubscriptionId: 'sub_1',
    })
    expect(result).toEqual({
      subscription: {
        active: false,
        status: 'PENDING',
        monthlyPrice: 99.99,
        paymentAvailable: true,
      },
      pix: openPix,
      cardCheckout: null,
    })
    expect(gateway.findOpenCardCheckout).not.toHaveBeenCalled()
  })

  it('creates a card subscription and returns the hosted payment page', async () => {
    const { useCase, gateway } = startUseCase()

    const result = await useCase.execute(ownerWithCard)

    expect(gateway.createMonthlySubscription).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethod: 'CREDIT_CARD' }),
    )
    expect(gateway.findOpenCardCheckout).toHaveBeenCalledWith('sub_1')
    expect(gateway.findOpenPix).not.toHaveBeenCalled()
    expect(result).toMatchObject({ pix: null, cardCheckout: openCardCheckout })
  })

  it('changes the payment method of a pending subscription before reading the payment', async () => {
    const calls: string[] = []
    const { useCase, gateway } = startUseCase({
      subscriptions: createSubscriptions({ findByTenant: async () => pendingSubscription() }),
      gateway: createGateway({
        updateSubscription: vi.fn(async () => {
          calls.push('change')
        }),
        findOpenCardCheckout: vi.fn(async () => {
          calls.push('read')
          return openCardCheckout
        }),
      }),
    })

    await useCase.execute(ownerWithCard)

    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
    expect(gateway.updateSubscription).toHaveBeenCalledWith('sub_1', {
      paymentMethod: 'CREDIT_CARD',
      value: 99.99,
    })
    expect(calls).toEqual(['change', 'read'])
  })

  it('reuses a pending subscription instead of creating another one', async () => {
    const { useCase, gateway } = startUseCase({
      subscriptions: createSubscriptions({ findByTenant: async () => pendingSubscription() }),
    })

    const result = await useCase.execute(owner)

    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
    expect(gateway.findOpenPix).toHaveBeenCalledWith('sub_1')
    expect(result.pix).toEqual(openPix)
  })

  it('creates another subscription when the stored one was deleted in the gateway', async () => {
    const { useCase, gateway, subscriptions } = startUseCase({
      subscriptions: createSubscriptions({
        findByTenant: async () => pendingSubscription({ gatewaySubscriptionId: 'sub_deleted' }),
      }),
      gateway: createGateway({ isSubscriptionOpen: async () => false }),
    })

    const result = await useCase.execute(owner)

    expect(gateway.updateSubscription).not.toHaveBeenCalled()
    expect(subscriptions.create).not.toHaveBeenCalled()
    expect(subscriptions.replace).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't1', gatewaySubscriptionId: 'sub_1' }),
    )
    expect(gateway.findOpenPix).toHaveBeenCalledWith('sub_1')
    expect(result.pix).toEqual(openPix)
  })

  it('charges the plan of the new account type when it changed before the payment', async () => {
    const { useCase, gateway, subscriptions } = startUseCase({
      tenant: subscriptionTenant('TRIAL', 'AGENCY'),
      subscriptions: createSubscriptions({ findByTenant: async () => pendingSubscription() }),
    })

    const result = await useCase.execute(owner)

    expect(gateway.updateSubscription).toHaveBeenCalledWith('sub_1', {
      paymentMethod: 'PIX',
      value: 199.99,
    })
    expect(subscriptions.replace).toHaveBeenCalledWith(
      expect.objectContaining({ accountType: 'AGENCY', monthlyPrice: 199.99 }),
    )
    expect(result.subscription.monthlyPrice).toBe(199.99)
  })

  it('waits for a new payment when a paid account went back to the trial', async () => {
    const { useCase, subscriptions } = startUseCase({
      subscriptions: createSubscriptions({
        findByTenant: async () => pendingSubscription({ status: 'ACTIVE' }),
      }),
    })

    const result = await useCase.execute(owner)

    expect(subscriptions.replace).toHaveBeenCalledTimes(1)
    expect(result.subscription.status).toBe('PENDING')
  })

  it('uses the company CNPJ before the owner CPF', async () => {
    const { useCase, gateway } = startUseCase({
      subscriptions: createSubscriptions({
        findPayer: async () => ({ ...payer, tenantCnpj: '11.222.333/0001-81' }),
      }),
    })

    await useCase.execute(owner)

    expect(gateway.createMonthlySubscription).toHaveBeenCalledWith(
      expect.objectContaining({ payer: expect.objectContaining({ cpfCnpj: '11222333000181' }) }),
    )
  })

  it('asks for the payer document before calling the gateway', async () => {
    const { useCase, gateway } = startUseCase({
      subscriptions: createSubscriptions({
        findPayer: async () => ({ ...payer, ownerCpf: null }),
      }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(SubscriptionPayerIncompleteError)
    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
  })

  it('lets an overdue owner start or reuse the subscription', async () => {
    const { useCase, subscriptions } = startUseCase({
      tenant: subscriptionTenant('SUSPENDED', 'BROKER'),
      subscriptions: createSubscriptions({
        findByTenant: async () => pendingSubscription({ status: 'ACTIVE' }),
      }),
    })

    const result = await useCase.execute(owner)

    expect(subscriptions.replace).toHaveBeenCalledTimes(1)
    expect(result.subscription.status).toBe('PENDING')
  })

  it('refuses a second subscription for an active account', async () => {
    const { useCase, gateway } = startUseCase({ tenant: subscriptionTenant('ACTIVE') })

    await expect(useCase.execute(owner)).rejects.toThrow(SubscriptionAlreadyActiveError)
    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
  })

  it('never charges a billing-exempt account', async () => {
    const { useCase, gateway, subscriptions } = startUseCase({
      tenant: { ...subscriptionTenant('TRIAL'), billingExempt: true },
    })

    await expect(useCase.execute(owner)).rejects.toThrow(SubscriptionBillingExemptError)
    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
    expect(subscriptions.create).not.toHaveBeenCalled()
  })

  it('reports the payment as unavailable when the gateway is off', async () => {
    const { useCase, gateway } = startUseCase({ paymentAvailable: false })

    await expect(useCase.execute(owner)).rejects.toThrow(PaymentGatewayUnavailableError)
    expect(gateway.createMonthlySubscription).not.toHaveBeenCalled()
  })

  it('returns no Pix while the gateway has not generated the first payment', async () => {
    const { useCase } = startUseCase({
      gateway: createGateway({ findOpenPix: async () => null }),
    })

    await expect(useCase.execute(owner)).resolves.toMatchObject({ pix: null })
  })

  it('keeps the subscription saved by a concurrent request', async () => {
    const subscriptions = createSubscriptions({
      findByTenant: async () => null,
      create: async () => null,
    })
    subscriptions.findByTenant = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingSubscription({ gatewaySubscriptionId: 'sub_first' }))
    const { useCase, gateway } = startUseCase({ subscriptions })

    await useCase.execute(owner)

    expect(gateway.updateSubscription).toHaveBeenCalledWith('sub_first', {
      paymentMethod: 'PIX',
      value: 99.99,
    })
    expect(gateway.findOpenPix).toHaveBeenCalledWith('sub_first')
  })

  it('lets only the account owner subscribe', async () => {
    await expect(startUseCase().useCase.execute(agent)).rejects.toMatchObject({ status: 403 })
  })
})
