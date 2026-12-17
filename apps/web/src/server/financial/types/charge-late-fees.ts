import type { LateFeeCalculation } from '@shared/contracts/financial/late-fee-calculation.types'

import type { ChargeType, StoredChargeStatus } from './charge'
import type { ContractLateFeeRates, LateFeeRates } from './late-fee-settings'

export interface ChargeLateFees extends LateFeeRates, LateFeeCalculation {}

export interface ChargeLateFeeRatesSource {
  type: ChargeType
  contractRates: ContractLateFeeRates | null
  defaults: LateFeeRates | null
}

export interface ChargeLateFeeSource {
  storedStatus: StoredChargeStatus
  amount: number
  dueDate: Date
  paidAt: Date | null
  lateFeeRates: LateFeeRates | null
  paidAmounts: ChargePaidAmounts | null
}

export interface ChargePaidAmounts extends LateFeeRates {
  paidAmount: number
  lateFeeAmount: number
  interestAmount: number
}
