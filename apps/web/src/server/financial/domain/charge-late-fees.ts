import { calculateLateFees, lateDays } from '@shared/contracts/financial/late-fee-calculation'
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

export function resolveChargeLateFeeRates(source: ChargeLateFeeRatesSource): LateFeeRates | null {
  if (source.type !== 'RECEIVABLE' || !source.contractRates) return null

  return effectiveLateFeeRates(source.contractRates, source.defaults)
}

export function chargePaidAmounts(
  charge: Pick<ChargeLateFeeSource, 'amount' | 'dueDate' | 'lateFeeRates'>,
  paidAt: Date,
): ChargePaidAmounts | null {
  if (!charge.lateFeeRates) return null

  const fees = calculateLateFees({
    amount: charge.amount,
    dueDate: calendarDay(charge.dueDate),
    referenceDate: calendarDay(paidAt),
    ...charge.lateFeeRates,
  })
  return {
    ...charge.lateFeeRates,
    paidAmount: fees.total,
    lateFeeAmount: fees.lateFee,
    interestAmount: fees.interest,
  }
}

export function chargeLateFees(charge: ChargeLateFeeSource, today: Date): ChargeLateFees | null {
  if (!charge.lateFeeRates || charge.storedStatus === 'CANCELED') return null

  if (charge.storedStatus === 'PAID') {
    const paid = charge.paidAmounts
    if (!paid) return null
    return {
      lateFeeRate: paid.lateFeeRate,
      monthlyInterestRate: paid.monthlyInterestRate,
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
    ...calculateLateFees({
      amount: charge.amount,
      dueDate: calendarDay(charge.dueDate),
      referenceDate: calendarDay(today),
      ...charge.lateFeeRates,
    }),
  }
}

export function withChargeState<T extends ChargeLateFeeSource>(item: T, today: Date) {
  return { ...withEffectiveStatus(item, today), lateFees: chargeLateFees(item, today) }
}
