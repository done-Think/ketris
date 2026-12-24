import { describe, expect, it } from 'vitest'

import { isSubscriptionRequired } from '../../utils/is-subscription-required'

describe('isSubscriptionRequired', () => {
  it.each(['SUBSCRIPTION_REQUIRED', 'TRIAL_EXPIRED'])('asks for the payment on %s', (code) => {
    expect(isSubscriptionRequired(code)).toBe(true)
  })

  it.each(['PLAN_LIMIT_REACHED', undefined, null])('ignores %s', (code) => {
    expect(isSubscriptionRequired(code)).toBe(false)
  })
})
