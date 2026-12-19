import { describe, expect, it } from 'vitest'

import { tenantPlanState } from '../../utils/tenant-plan-state'
import { apiExpiredTrialAccess, apiTrialSubscription } from '../fixtures/dashboard'

const validTrial = { ...apiExpiredTrialAccess, trialExpired: false }

describe('tenantPlanState', () => {
  it('puts an active subscription before the trial', () => {
    expect(
      tenantPlanState(
        { ...apiTrialSubscription, active: true, status: 'ACTIVE' },
        apiExpiredTrialAccess,
      ),
    ).toBe('ACTIVE')
  })

  it('puts a pending payment before the trial', () => {
    expect(
      tenantPlanState({ ...apiTrialSubscription, status: 'PENDING' }, apiExpiredTrialAccess),
    ).toBe('PENDING')
  })

  it('separates a valid trial from an expired one', () => {
    expect(tenantPlanState(apiTrialSubscription, validTrial)).toBe('TRIAL')
    expect(tenantPlanState(apiTrialSubscription, apiExpiredTrialAccess)).toBe('EXPIRED')
  })

  it('asks for the subscription when the account has no trial', () => {
    expect(tenantPlanState(apiTrialSubscription)).toBe('REQUIRED')
    expect(tenantPlanState(apiTrialSubscription, { trialEndsAt: null, trialExpired: false })).toBe(
      'REQUIRED',
    )
  })
})
