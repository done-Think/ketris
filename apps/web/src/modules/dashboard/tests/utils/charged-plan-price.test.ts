import { describe, expect, it } from 'vitest'

import { chargedPlanPrice } from '../../utils/charged-plan-price'
import { apiTrialSubscription } from '../fixtures/dashboard'

describe('chargedPlanPrice', () => {
  it('uses the price of one month of access', () => {
    expect(chargedPlanPrice({ ...apiTrialSubscription, monthlyPrice: 39.99 })).toBe(39.99)
  })

  it('leaves the estimated charge to an account with paid access', () => {
    expect(chargedPlanPrice({ ...apiTrialSubscription, accessUntil: '2027-01-17' })).toBeUndefined()
  })
})
