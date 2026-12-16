import {
  calculateLateFees,
  lateDays,
  withoutWaivedFees,
} from '@shared/contracts/financial/late-fee-calculation'
import type { LateFeeCalculation } from '@shared/contracts/financial/late-fee-calculation.types'
import { effectiveLateFeeRates } from '@shared/contracts/financial/late-fee-rates'

import type {
  ChargeLateFeeRatesSource,
  ChargeLateFeeSource,
  ChargeLateFees,
  ChargePaidAmounts,
} from '../types/charge-late-fees'
import type { LateFeeRates } from '../types/late-fee-settings'
import { withEffectiveStatus } from './charge-status'

const calendarDay = (date: Date) => date.toISOString().slice(0, 10)

function openChargeLateFees(
  charge: Pick<ChargeLateFeeSource, 'amount' | 'dueDate' | 'waivers'>,
  rates: LateFeeRates,
  date: Date,
): LateFeeCalculation {
  const fees = calculateLateFees({
    amount: charge.amount,
    dueDate: calendarDay(charge.dueDate),
    referenceDate: calendarDay(date),
    ...rates,
  })
  return withoutWaivedFees(fees, charge.amount, charge.waivers)
}

export function resolveChargeLateFeeRates(source: ChargeLateFeeRatesSource): LateFeeRates | null {
  if (source.type !== 'RECEIVABLE' || !source.contractRates) return null

  return effectiveLateFeeRates(source.contractRates, source.defaults)
}

export function chargePaidAmounts(
  charge: Pick<ChargeLateFeeSource, 'amount' | 'dueDate' | 'lateFeeRates' | 'waivers'>,
  paidAt: Date,
): ChargePaidAmounts | null {
  if (!charge.lateFeeRates) return null

  const fees = openChargeLateFees(charge, charge.lateFeeRates, paidAt)
  return {
    ...charge.lateFeeRates,
    paidAmount: fees.total,
    lateFeeAmount: fees.lateFee,
    interestAmount: fees.interest,
  }
}

export function chargeLateFees(charge: ChargeLateFeeSource, today: Date): ChargeLateFees | null {
  if (!charge.lateFeeRates || charge.storedStatus === 'CANCELED') return null
  const waived = { lateFeeWaived: charge.waivers.lateFee, interestWaived: charge.waivers.interest }

  if (charge.storedStatus === 'PAID') {
    const paid = charge.paidAmounts
    if (!paid) return null
    return {
      lateFeeRate: paid.lateFeeRate,
      monthlyInterestRate: paid.monthlyInterestRate,
      ...waived,
      daysLate: charge.paidAt
        ? lateDays(calendarDay(charge.dueDate), calendarDay(charge.paidAt))
        : 0,
      lateFee: paid.lateFeeAmount,
      interest: paid.interestAmount,
      total: paid.paidAmount,
    }
  }

  return {
    ...charge.lateFeeRates,
    ...waived,
    ...openChargeLateFees(charge, charge.lateFeeRates, today),
  }
}

export function withChargeState<T extends ChargeLateFeeSource>(item: T, today: Date) {
  return { ...withEffectiveStatus(item, today), lateFees: chargeLateFees(item, today) }
}
