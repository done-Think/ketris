import type { Contract } from './contract.entity'
import type {
  ContractAmendment,
  ContractRenewal,
  ContractTermination,
  ContractVersionSnapshot,
} from '../types/workflow'
import { ContractLifecycleInvalidError, ContractLifecycleNotAllowedError } from './errors'

const DAY_MS = 86_400_000

/** Days before the end date on which the parties are warned, from the earliest to the latest. */
export const EXPIRY_NOTICE_DAYS = [90, 60, 30] as const
export type ExpiryNoticeDays = (typeof EXPIRY_NOTICE_DAYS)[number]

/** Months of rent of the contractual penalty when the parties did not agree another figure. */
export const DEFAULT_PENALTY_MONTHS = 3

function calendarDay(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((calendarDay(to) - calendarDay(from)) / DAY_MS)
}

/**
 * The notice that is due for an end date: the closest threshold already crossed. A contract that
 * ended, or is still more than 90 days away, has none.
 */
export function currentExpiryNoticeDays(endDate: Date, today: Date): ExpiryNoticeDays | null {
  const remaining = daysBetween(today, endDate)
  if (remaining < 0) return null
  return [...EXPIRY_NOTICE_DAYS].reverse().find((days) => remaining <= days) ?? null
}

function assertActive(contract: Pick<Contract, 'status'>) {
  if (contract.status !== 'ACTIVE') throw new ContractLifecycleNotAllowedError()
}

export function assertRenewable(
  contract: Pick<Contract, 'status' | 'endDate'>,
  renewal: Pick<ContractRenewal, 'endDate'>,
) {
  assertActive(contract)
  if (renewal.endDate <= contract.endDate)
    throw new ContractLifecycleInvalidError('O novo término deve ser posterior ao atual.')
}

export function assertAmendable(
  contract: Pick<
    Contract,
    'status' | 'amount' | 'startDate' | 'endDate' | 'guaranteeType' | 'notes'
  >,
  amendment: ContractAmendment,
) {
  assertActive(contract)
  const amountChanged = amendment.amount !== null && amendment.amount !== contract.amount
  const guaranteeChanged =
    amendment.guaranteeType !== null && amendment.guaranteeType !== contract.guaranteeType
  const notesChanged = amendment.notes !== null && amendment.notes !== contract.notes
  if (!amountChanged && !guaranteeChanged && !notesChanged)
    throw new ContractLifecycleInvalidError('O aditivo não altera nenhum dado do contrato.')
  if (amountChanged) {
    if (!amendment.effectiveFrom)
      throw new ContractLifecycleInvalidError('Informe a partir de quando o novo valor vale.')
    if (amendment.effectiveFrom < contract.startDate || amendment.effectiveFrom > contract.endDate)
      throw new ContractLifecycleInvalidError(
        'A vigência do aditivo deve estar dentro do período do contrato.',
      )
  }
}

export function assertTerminable(
  contract: Pick<Contract, 'status' | 'startDate'>,
  termination: Pick<ContractTermination, 'exitDate'>,
) {
  assertActive(contract)
  if (termination.exitDate < contract.startDate)
    throw new ContractLifecycleInvalidError('A data de saída não pode ser anterior ao início.')
}

/**
 * Penalty of an early exit (Lei do Inquilinato, art. 4º): the agreed penalty, here a number of
 * rents, reduced in proportion to the part of the contract already served. Leaving on or after
 * the end date costs nothing.
 */
export function computeTerminationPenalty(input: {
  amount: number
  penaltyMonths: number
  startDate: Date
  endDate: Date
  exitDate: Date
}): number {
  const total = daysBetween(input.startDate, input.endDate)
  const remaining = daysBetween(input.exitDate, input.endDate)
  if (total <= 0 || remaining <= 0) return 0
  const proportion = Math.min(remaining / total, 1)
  return Math.round(input.amount * input.penaltyMonths * proportion * 100) / 100
}

export function toVersionSnapshot(
  contract: Pick<Contract, 'amount' | 'dueDay' | 'endDate' | 'guaranteeType' | 'notes' | 'status'>,
): ContractVersionSnapshot {
  return {
    amount: contract.amount,
    dueDay: contract.dueDay,
    endDate: contract.endDate.toISOString().slice(0, 10),
    guaranteeType: contract.guaranteeType,
    notes: contract.notes,
    status: contract.status,
  }
}
