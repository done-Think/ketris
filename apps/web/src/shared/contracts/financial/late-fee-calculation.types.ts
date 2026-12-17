export interface LateFeeCalculationInput {
  amount: number
  dueDate: string
  referenceDate: string
  lateFeeRate: number
  monthlyInterestRate: number
}

export interface LateFeeCalculation {
  daysLate: number
  lateFee: number
  interest: number
  total: number
}

export interface LateFeeWaivers {
  lateFee: boolean
  interest: boolean
}
