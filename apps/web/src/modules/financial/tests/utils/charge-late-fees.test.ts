import { describe, expect, it } from 'vitest'

import { mapChargeFromApi } from '../../utils/charge-adapter'
import { chargeLateFeesOn, hasLateCharges } from '../../utils/charge-late-fees'
import { apiCharge } from '../fixtures/charge'

const lateFees = {
  lateFeeRate: 2,
  monthlyInterestRate: 1,
  daysLate: 15,
  lateFee: 56,
  interest: 14,
  total: 2870,
  lateFeeWaived: false,
  interestWaived: false,
}

describe('charge late fees', () => {
  it('only counts as late when the late fee or the interest add something', () => {
    expect(hasLateCharges(null)).toBe(false)
    expect(hasLateCharges({ ...lateFees, lateFee: 0, interest: 0, total: 2800 })).toBe(false)
    expect(hasLateCharges(lateFees)).toBe(true)
  })

  it('recalculates the charges for another date with the rates of the charge', () => {
    const charge = mapChargeFromApi(apiCharge({ lateFees }))

    expect(chargeLateFeesOn(charge, '2026-11-09')).toEqual({
      lateFeeRate: 2,
      monthlyInterestRate: 1,
      daysLate: 30,
      lateFee: 56,
      interest: 28,
      total: 2884,
      lateFeeWaived: false,
      interestWaived: false,
    })
  })

  it('leaves out of the recalculation what was waived', () => {
    const charge = mapChargeFromApi(apiCharge({ lateFees: { ...lateFees, lateFeeWaived: true } }))

    expect(chargeLateFeesOn(charge, '2026-11-09')).toMatchObject({
      lateFee: 0,
      interest: 28,
      total: 2828,
    })
  })

  it('keeps the charges of today while the date is incomplete', () => {
    const charge = mapChargeFromApi(apiCharge({ lateFees }))

    expect(chargeLateFeesOn(charge, '2026-11')).toEqual(lateFees)
  })

  it('has nothing to calculate for a charge without late payment rates', () => {
    expect(chargeLateFeesOn(mapChargeFromApi(apiCharge()), '2026-11-09')).toBeNull()
  })
})
