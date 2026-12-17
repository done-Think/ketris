export interface LateFeeRateValues {
  lateFeeRate: number
  monthlyInterestRate: number
}

export type OwnLateFeeRateValues = { [Rate in keyof LateFeeRateValues]: number | null }
