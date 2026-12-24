import { describe, expect, it } from 'vitest'

import { GetTenantSubscriptionUseCase } from '../../../application/use-cases/get-tenant-subscription.use-case'
import {
  createSubscriptions,
  createTenants,
  pendingSubscription,
  subscriptionTenant,
} from '../../fixtures/tenant-subscription'

const owner = { actorTenantId: 't1', actorRole: 'OWNER' as const }

describe('GetTenantSubscriptionUseCase', () => {
  it('reports a trial account without subscription', async () => {
    const state = await new GetTenantSubscriptionUseCase(
      createTenants(subscriptionTenant('TRIAL')),
      createSubscriptions(),
      () => true,
    ).execute(owner)

    expect(state).toEqual({
      active: false,
      status: 'NONE',
      monthlyPrice: null,
      paymentAvailable: true,
    })
  })

  it('treats an account activated by the platform admin as active', async () => {
    const state = await new GetTenantSubscriptionUseCase(
      createTenants(subscriptionTenant('ACTIVE')),
      createSubscriptions(),
      () => false,
    ).execute(owner)

    expect(state).toMatchObject({ active: true, status: 'NONE', paymentAvailable: false })
  })

  it('reports a pending subscription with its price', async () => {
    const state = await new GetTenantSubscriptionUseCase(
      createTenants(subscriptionTenant('TRIAL')),
      createSubscriptions({ findByTenant: async () => pendingSubscription() }),
      () => true,
    ).execute(owner)

    expect(state).toMatchObject({ active: false, status: 'PENDING', monthlyPrice: 99.99 })
  })

  it('hides the old price when the account type changed before the payment', async () => {
    const state = await new GetTenantSubscriptionUseCase(
      createTenants(subscriptionTenant('TRIAL', 'AGENCY')),
      createSubscriptions({ findByTenant: async () => pendingSubscription() }),
      () => true,
    ).execute(owner)

    expect(state).toMatchObject({ status: 'PENDING', monthlyPrice: null })
  })
})
