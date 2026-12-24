import { describe, expect, it } from 'vitest'

import type { TenantPlanStateParams } from '../../types/tenant-plan'
import { needsPlanPayment, overdueReason, tenantPlanState } from '../../utils/tenant-plan-state'
import { apiExpiredTrialAccess, apiTrialSubscription } from '../fixtures/dashboard'

const now = new Date('2027-04-05T15:00:00.000Z')

const stateOf = (params: Partial<TenantPlanStateParams> = {}) =>
  tenantPlanState({ billingExempt: false, subscription: apiTrialSubscription, now, ...params })

const paidUntil = (accessUntil: string) => ({
  subscription: { ...apiTrialSubscription, accessUntil },
})

describe('tenantPlanState', () => {
  it('puts the billing exemption before everything else', () => {
    expect(
      stateOf({
        billingExempt: true,
        access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
      }),
    ).toBe('EXEMPT')
  })

  it('returns OVERDUE for a suspended account even with a future access date', () => {
    const state = stateOf({
      ...paidUntil('2027-06-10'),
      access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
    })

    expect(state).toBe('OVERDUE')
    expect(needsPlanPayment(state)).toBe(true)
  })

  it('is ACTIVE 6 days before accessUntil', () => {
    expect(stateOf(paidUntil('2027-04-11'))).toBe('ACTIVE')
  })

  it('is EXPIRING 5 days before accessUntil', () => {
    expect(stateOf(paidUntil('2027-04-10'))).toBe('EXPIRING')
  })

  it('is EXPIRING on the last day of access', () => {
    expect(stateOf(paidUntil('2027-04-05'))).toBe('EXPIRING')
  })

  it('uses the Brasília day: 23:30 on the due day is still EXPIRING', () => {
    expect(stateOf({ ...paidUntil('2027-04-10'), now: new Date('2027-04-11T02:30:00.000Z') })).toBe(
      'EXPIRING',
    )
  })

  it('is OVERDUE the day after accessUntil', () => {
    expect(stateOf(paidUntil('2027-04-04'))).toBe('OVERDUE')
  })

  it('puts paid access before the trial', () => {
    expect(
      stateOf({
        ...paidUntil('2027-06-10'),
        access: { ...apiExpiredTrialAccess, trialExpired: false },
      }),
    ).toBe('ACTIVE')
  })

  it('is TRIAL while the trial is valid and OVERDUE after it ended without payment', () => {
    expect(stateOf({ access: { ...apiExpiredTrialAccess, trialExpired: false } })).toBe('TRIAL')
    expect(stateOf({ access: apiExpiredTrialAccess })).toBe('OVERDUE')
  })

  it('is OVERDUE when the server reports no access and there is no date', () => {
    expect(stateOf({ subscription: { ...apiTrialSubscription, hasAccess: false } })).toBe('OVERDUE')
  })
})

describe('needsPlanPayment', () => {
  it('lets every account but the exempt one pay 1 month', () => {
    expect(needsPlanPayment('EXEMPT')).toBe(false)
    expect((['TRIAL', 'ACTIVE', 'EXPIRING', 'OVERDUE'] as const).every(needsPlanPayment)).toBe(true)
  })
})

describe('overdueReason', () => {
  const access = { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null }

  it('is EXPIRED when the access date is in the past', () => {
    expect(overdueReason({ accessUntil: '2027-04-04', access, now })).toBe('EXPIRED')
  })

  it('is MANUAL for a suspended account with a future or empty access date', () => {
    expect(overdueReason({ accessUntil: '2027-04-10', access, now })).toBe('MANUAL')
    expect(overdueReason({ accessUntil: null, access, now })).toBe('MANUAL')
  })

  it('is TRIAL_ENDED for an expired trial without an access date', () => {
    expect(overdueReason({ accessUntil: null, access: apiExpiredTrialAccess, now })).toBe(
      'TRIAL_ENDED',
    )
  })
})
