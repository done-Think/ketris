import { calculateLateFees } from '@shared/contracts/financial/late-fee-calculation'

import type { Charge } from '../types/charge'
import type { ApiChargeLateFees } from '../types/service'

const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/

export function hasLateCharges(lateFees: ApiChargeLateFees | null): lateFees is ApiChargeLateFees {
  return Boolean(lateFees && lateFees.lateFee + lateFees.interest > 0)
}

export function chargeLateFeesOn(charge: Charge, date: string): ApiChargeLateFees | null {
  if (!charge.lateFees || !calendarDatePattern.test(date)) return charge.lateFees
  return {
    ...charge.lateFees,
    ...calculateLateFees({
      amount: charge.amount,
      dueDate: charge.dueDate,
      referenceDate: date,
      lateFeeRate: charge.lateFees.lateFeeRate,
      monthlyInterestRate: charge.lateFees.monthlyInterestRate,
    }),
  }
}
