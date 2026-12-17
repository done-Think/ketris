import type { ChargeChanges, StoredCharge } from '../types/charge-entity'
import type {
  ChargeLateFeeWaiverField,
  ChargeLateFeeWaiverRequest,
} from '../types/charge-late-fees'
import type { ChargeEditableField, StoredChargeStatus } from '../types/charge'
import { chargeLateFees } from './charge-late-fees'
import { isOpenChargeStatus } from './charge-status'
import {
  ChargeAlreadySettledError,
  ChargeHasMovementError,
  ChargeLockedError,
  ChargeNotPaidError,
  ChargeNothingToWaiveError,
} from './errors'

const lockedFields: readonly ChargeEditableField[] = ['type', 'amount', 'dueDate']

export function changedChargeFields(
  charge: StoredCharge,
  changes: ChargeChanges,
): ChargeEditableField[] {
  const changed: ChargeEditableField[] = []
  if (changes.description !== undefined && changes.description !== charge.description)
    changed.push('description')
  if (changes.type !== undefined && changes.type !== charge.type) changed.push('type')
  if (changes.amount !== undefined && changes.amount !== charge.amount) changed.push('amount')
  if (changes.dueDate !== undefined && changes.dueDate.getTime() !== charge.dueDate.getTime())
    changed.push('dueDate')
  return changed
}

export function assertCanEditCharge(charge: StoredCharge, changed: ChargeEditableField[]): void {
  if (isOpenChargeStatus(charge.storedStatus)) return
  if (changed.some((field) => lockedFields.includes(field))) throw new ChargeLockedError()
}

export function assertCanSettleCharge(charge: StoredCharge): void {
  if (!isOpenChargeStatus(charge.storedStatus)) throw new ChargeAlreadySettledError()
}

export function assertCanReversePayment(charge: StoredCharge): void {
  if (charge.storedStatus !== 'PAID') throw new ChargeNotPaidError()
}

export function statusAfterPaymentReversal(
  statusBeforePayment: StoredChargeStatus | null,
): StoredChargeStatus {
  return statusBeforePayment && isOpenChargeStatus(statusBeforePayment)
    ? statusBeforePayment
    : 'PENDING'
}

export function assertCanDeleteCharge(charge: StoredCharge, hasMovement: boolean): void {
  if (!isOpenChargeStatus(charge.storedStatus) || hasMovement) throw new ChargeHasMovementError()
}

export function lateFeeWaiverFields(
  charge: StoredCharge,
  request: ChargeLateFeeWaiverRequest,
  today: Date,
): ChargeLateFeeWaiverField[] {
  assertCanSettleCharge(charge)
  const due = chargeLateFees(charge, today)

  const fields: ChargeLateFeeWaiverField[] = []
  if (request.waiveLateFee && due && due.lateFee > 0) fields.push('lateFee')
  if (request.waiveInterest && due && due.interest > 0) fields.push('interest')
  if (fields.length === 0) throw new ChargeNothingToWaiveError()
  return fields
}
