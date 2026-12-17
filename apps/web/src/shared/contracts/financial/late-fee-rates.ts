import type { LateFeeRateValues, OwnLateFeeRateValues } from './late-fee-rates.types'

export const LATE_FEE_RATE_MAX = 20
export const MONTHLY_INTEREST_RATE_MAX = 10
export const LATE_FEE_RATE_STEP = 0.01

export function effectiveLateFeeRates(
  own: OwnLateFeeRateValues,
  accountDefaults: LateFeeRateValues | null,
): LateFeeRateValues {
  return {
    lateFeeRate: own.lateFeeRate ?? accountDefaults?.lateFeeRate ?? 0,
    monthlyInterestRate: own.monthlyInterestRate ?? accountDefaults?.monthlyInterestRate ?? 0,
  }
}
