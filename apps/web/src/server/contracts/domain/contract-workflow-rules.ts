import { normalizeEmail } from '@server/shared/normalize-email'
import { digitsOnly } from '@shared/lib/utils/digits'
import type { Contract } from './contract.entity'
import type { NewContractParty } from '../types/contract-entity'
import type {
  ContractEditData,
  ContractEditableState,
  ContractRentAdjustment,
} from '../types/workflow'
import {
  ContractEditingLockedError,
  ContractRentAdjustmentInvalidError,
  ContractRentAdjustmentNotAllowedError,
  ContractTransitionNotAllowedError,
} from './errors'

export function assertContractEditable(contract: ContractEditableState) {
  if (
    !['DRAFT', 'IN_REVIEW', 'AWAITING_SIGNATURE'].includes(contract.status) ||
    contract.parties.some((party) => party.signatureStatus === 'SIGNED')
  )
    throw new ContractEditingLockedError()
}

export function assertContractTransition(status: Contract['status'], action: 'CANCEL' | 'CLOSE') {
  if (action === 'CLOSE' ? status !== 'ACTIVE' : ['ACTIVE', 'CANCELED', 'CLOSED'].includes(status))
    throw new ContractTransitionNotAllowedError()
}

/**
 * The adjustment value is decided by the people involved (broker, agency, owner), never computed
 * from the index. The system only checks that it can be applied to this contract.
 */
export function assertRentAdjustable(
  contract: Pick<Contract, 'status' | 'amount' | 'startDate' | 'endDate'>,
  adjustment: ContractRentAdjustment,
) {
  if (contract.status !== 'ACTIVE') throw new ContractRentAdjustmentNotAllowedError()
  if (adjustment.amount === contract.amount)
    throw new ContractRentAdjustmentInvalidError('O novo valor é igual ao aluguel atual.')
  if (adjustment.effectiveFrom < contract.startDate || adjustment.effectiveFrom > contract.endDate)
    throw new ContractRentAdjustmentInvalidError(
      'A vigência do reajuste deve estar dentro do período do contrato.',
    )
}

function partyValues(party: NewContractParty) {
  return [
    party.role,
    party.name.trim(),
    digitsOnly(party.cpf),
    normalizeEmail(party.email),
    digitsOnly(party.phone ?? ''),
  ]
}

export function sameContractPartyValues(left: NewContractParty, right: NewContractParty) {
  return JSON.stringify(partyValues(left)) === JSON.stringify(partyValues(right))
}

export function contractChangedFields(contract: Contract, data: ContractEditData): string[] {
  const fields: string[] = []
  for (const field of [
    'type',
    'amount',
    'dueDay',
    'adjustmentIndex',
    'guaranteeType',
    'notes',
  ] as const)
    if (contract[field] !== data[field]) fields.push(field)
  for (const field of ['lateFeeRate', 'monthlyInterestRate'] as const)
    if (data[field] !== undefined && contract[field] !== data[field]) fields.push(field)
  for (const field of ['startDate', 'endDate'] as const)
    if (contract[field].getTime() !== data[field].getTime()) fields.push(field)
  const existingParties = new Map(contract.parties.map((party) => [party.role, party]))
  if (
    contract.parties.length !== data.parties.length ||
    data.parties.some((party) => {
      const existing = existingParties.get(party.role)
      return !existing || !sameContractPartyValues(existing, party)
    })
  )
    fields.push('parties')
  return fields
}
