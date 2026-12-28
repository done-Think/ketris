import { describe, expect, it } from 'vitest'

import { chargedPlanPrice } from '../../utils/charged-plan-price'
import { apiTrialSubscription } from '../fixtures/dashboard'

describe('chargedPlanPrice', () => {
  it('uses the price of one month of access', () => {
    expect(chargedPlanPrice({ ...apiTrialSubscription, monthlyPrice: 39.99 })).toBe(39.99)
  })

  it('charges the same price while access is still valid', () => {
    expect(
      chargedPlanPrice({ ...apiTrialSubscription, accessUntil: '2027-04-10', monthlyPrice: 39.99 }),
    ).toBe(39.99)
  })
})
