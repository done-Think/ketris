import type {
  LateFeeCalculation,
  LateFeeWaivers,
} from '@shared/contracts/financial/late-fee-calculation.types'

import type { ChargeType, StoredChargeStatus } from './charge'
import type { ContractLateFeeRates, LateFeeRates } from './late-fee-settings'

export interface ChargeLateFees extends LateFeeRates, LateFeeCalculation {
  lateFeeWaived: boolean
  interestWaived: boolean
}

export type ChargeLateFeeWaivers = LateFeeWaivers

export type ChargeLateFeeWaiverField = keyof ChargeLateFeeWaivers

export interface ChargeLateFeeWaiverRequest {
  waiveLateFee: boolean
  waiveInterest: boolean
}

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
  waivers: ChargeLateFeeWaivers
}

export interface ChargePaidAmounts extends LateFeeRates {
  paidAmount: number
  lateFeeAmount: number
  interestAmount: number
}
