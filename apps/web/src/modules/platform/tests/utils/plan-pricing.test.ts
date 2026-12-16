import { describe, expect, it } from 'vitest'

import { calculateMonthlyTotal } from '../../utils/plan-pricing'

describe('calculateMonthlyTotal', () => {
  it('soma o preço base e cada unidade acima do limite, em centavos', () => {
    expect(calculateMonthlyTotal(99.99, 10, 9.99, 10)).toBe(99.99)
    expect(calculateMonthlyTotal(99.99, 10, 9.99, 12)).toBe(119.97)
    expect(calculateMonthlyTotal(199.99, 10, 19.99, 13)).toBe(259.96)
  })
})
