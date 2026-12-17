import type { Prisma } from '@prisma/client'
import type { LateFeeRateValues } from '@shared/contracts/financial/late-fee-rates.types'

import type { ChargeReadActor } from './charge-read'

export type LateFeeRates = LateFeeRateValues

export interface LateFeeSettings extends LateFeeRates {
  updatedAt: Date | null
}

export type LateFeeSettingsActor = ChargeReadActor

export interface UpdateLateFeeSettingsInput extends LateFeeSettingsActor, LateFeeRates {}

export interface LateFeeSettingsWrite extends LateFeeRates {
  tenantId: string
  updatedById: string
}

export type LateFeeSettingsReader = Pick<Prisma.TransactionClient, 'agencyLateFeeSettings'>

export type LateFeeSettingsRow = Pick<
  Prisma.AgencyLateFeeSettingsGetPayload<object>,
  'lateFeeRate' | 'monthlyInterestRate' | 'updatedAt'
>

export interface ContractLateFeeRates {
  lateFeeRate: number | null
  monthlyInterestRate: number | null
}
