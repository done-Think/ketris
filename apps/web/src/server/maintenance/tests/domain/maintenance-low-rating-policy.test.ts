import { describe, expect, it } from 'vitest'

import { hasLowRatingStreak, trailingLowRatings } from '../../domain/maintenance-low-rating-policy'

describe('trailingLowRatings', () => {
  it('conta as notas até 2,0 no fim da sequência e para na primeira acima', () => {
    expect(trailingLowRatings([])).toBe(0)
    expect(trailingLowRatings([2])).toBe(1)
    expect(trailingLowRatings([5, 2, 1.5])).toBe(2)
    expect(trailingLowRatings([1, 1, 1])).toBe(3)
    expect(trailingLowRatings([1, 1, 4])).toBe(0)
  })

  it('trata 2,0 como nota baixa e 2,1 como nota boa', () => {
    expect(hasLowRatingStreak([2, 2])).toBe(true)
    expect(hasLowRatingStreak([2, 2.1])).toBe(false)
    expect(hasLowRatingStreak([2.1, 2])).toBe(false)
  })
})
