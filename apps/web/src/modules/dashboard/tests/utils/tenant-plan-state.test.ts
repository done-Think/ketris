import { describe, expect, it } from 'vitest'

import type { TenantPlanStateParams } from '../../types/tenant-plan'
import { needsPlanPayment, tenantPlanState } from '../../utils/tenant-plan-state'
import { apiExpiredTrialAccess, apiTrialSubscription } from '../fixtures/dashboard'

const stateOf = (params: Partial<TenantPlanStateParams> = {}) =>
  tenantPlanState({ billingExempt: false, subscription: apiTrialSubscription, ...params })

describe('tenantPlanState', () => {
  it('returns OVERDUE for a suspended account even with an old active subscription', () => {
    const state = stateOf({
      subscription: { ...apiTrialSubscription, accessUntil: '2027-01-17' },
      access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
    })

    expect(state).toBe('OVERDUE')
    expect(needsPlanPayment(state)).toBe(true)
  })

  it('keeps a billing-exempt account exempt even when suspended', () => {
    expect(
      stateOf({
        billingExempt: true,
        access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
      }),
    ).toBe('EXEMPT')
  })

  it('puts the billing exemption before everything else', () => {
    expect(
      stateOf({
        billingExempt: true,
        subscription: { ...apiTrialSubscription, pendingPaymentId: 'pay_1' },
        access: apiExpiredTrialAccess,
      }),
    ).toBe('EXEMPT')
  })

  it('puts an active subscription before the trial', () => {
    expect(
      stateOf({
        subscription: { ...apiTrialSubscription, accessUntil: '2027-01-17' },
        access: apiExpiredTrialAccess,
      }),
    ).toBe('ACTIVE')
  })

  it('puts a pending payment before the trial', () => {
    expect(
      stateOf({
        subscription: { ...apiTrialSubscription, pendingPaymentId: 'pay_1' },
        access: apiExpiredTrialAccess,
      }),
    ).toBe('PENDING')
  })

  it('separates a valid trial from an expired one', () => {
    expect(stateOf({ access: { ...apiExpiredTrialAccess, trialExpired: false } })).toBe('TRIAL')
    expect(stateOf({ access: apiExpiredTrialAccess })).toBe('EXPIRED')
  })

  it('asks for the subscription when the account has no trial', () => {
    expect(stateOf()).toBe('REQUIRED')
    expect(
      stateOf({
        access: { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null },
      }),
    ).toBe('REQUIRED')
  })
})

describe('needsPlanPayment', () => {
  it('asks for payment only when the account is neither exempt nor active', () => {
    expect((['EXEMPT', 'ACTIVE'] as const).some(needsPlanPayment)).toBe(false)
    expect((['PENDING', 'TRIAL', 'EXPIRED', 'REQUIRED'] as const).every(needsPlanPayment)).toBe(
      true,
    )
  })
})
