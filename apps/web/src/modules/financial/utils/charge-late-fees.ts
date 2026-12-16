import {
  calculateLateFees,
  withoutWaivedFees,
} from '@shared/contracts/financial/late-fee-calculation'

import type { Charge } from '../types/charge'
import type { ApiChargeLateFees } from '../types/service'

const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/

export function hasLateCharges(lateFees: ApiChargeLateFees | null): lateFees is ApiChargeLateFees {
  return Boolean(lateFees && lateFees.lateFee + lateFees.interest > 0)
}

export function hasLateFeeLines(lateFees: ApiChargeLateFees | null): lateFees is ApiChargeLateFees {
  if (!lateFees) return false
  return (
    lateFees.lateFee + lateFees.interest > 0 || lateFees.lateFeeWaived || lateFees.interestWaived
  )
}

export function chargeLateFeesOn(charge: Charge, date: string): ApiChargeLateFees | null {
  const lateFees = charge.lateFees
  if (!lateFees || !calendarDatePattern.test(date)) return lateFees
  const fees = calculateLateFees({
    amount: charge.amount,
    dueDate: charge.dueDate,
    referenceDate: date,
    lateFeeRate: lateFees.lateFeeRate,
    monthlyInterestRate: lateFees.monthlyInterestRate,
  })
  return {
    ...lateFees,
    ...withoutWaivedFees(fees, charge.amount, {
      lateFee: lateFees.lateFeeWaived,
      interest: lateFees.interestWaived,
    }),
  }
}
