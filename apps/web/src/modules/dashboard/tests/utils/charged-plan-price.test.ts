import { describe, expect, it } from 'vitest'

import { chargedPlanPrice } from '../../utils/charged-plan-price'
import { apiTenantPlan, apiTrialSubscription } from '../fixtures/dashboard'

describe('chargedPlanPrice', () => {
  it('uses the price of the subscription when there is one', () => {
    expect(chargedPlanPrice(apiTenantPlan, { ...apiTrialSubscription, monthlyPrice: 39.99 })).toBe(
      39.99,
    )
  })

  it('uses the plan price before the subscription', () => {
    expect(chargedPlanPrice(apiTenantPlan, apiTrialSubscription)).toBe(49.99)
  })

  it('leaves the estimated charge to an account activated without a subscription', () => {
    expect(
      chargedPlanPrice(apiTenantPlan, { ...apiTrialSubscription, active: true }),
    ).toBeUndefined()
  })
})
