import { describe, expect, it } from 'vitest'

import { effectiveLateFeeRates } from '@shared/contracts/financial/late-fee-rates'

describe('effectiveLateFeeRates', () => {
  it('keeps the rates of the contract, including zero', () => {
    expect(
      effectiveLateFeeRates(
        { lateFeeRate: 0, monthlyInterestRate: 1.5 },
        { lateFeeRate: 2, monthlyInterestRate: 1 },
      ),
    ).toEqual({ lateFeeRate: 0, monthlyInterestRate: 1.5 })
  })

  it('takes from the account what the contract leaves empty', () => {
    expect(
      effectiveLateFeeRates(
        { lateFeeRate: null, monthlyInterestRate: 1.5 },
        { lateFeeRate: 2, monthlyInterestRate: 1 },
      ),
    ).toEqual({ lateFeeRate: 2, monthlyInterestRate: 1.5 })
  })

  it('uses zero when neither the contract nor the account has a rate', () => {
    expect(effectiveLateFeeRates({ lateFeeRate: null, monthlyInterestRate: null }, null)).toEqual({
      lateFeeRate: 0,
      monthlyInterestRate: 0,
    })
  })
})
