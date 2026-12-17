import { middayInTimeZone } from '@shared/contracts/time/time-zone-calendar'
import { CONTRACT_DOCUMENT_MAX_BYTES } from '../config/document-limits'
import type {
  ActivationPropertyPurpose,
  ActivationPropertyStatus,
  ContractActivationPlan,
  ContractSignatureSubject,
  ContractSignatureState,
  ManualSignatureDecision,
  ManualSignatureRequest,
} from '../types/contract-activation'
import { computeFirstDueDate, computeRentDueDates } from './contract-billing'
import {
  ContractDocumentNotFoundError,
  ContractDocumentOutdatedError,
  ContractEvidenceRequiredError,
  ContractPartyAlreadySignedError,
  ContractPartyNotFoundError,
  ContractPropertyHasActiveContractError,
  ContractTransitionNotAllowedError,
} from './errors'

export function decideManualSignature(
  contract: ContractSignatureSubject,
  request: ManualSignatureRequest,
): ManualSignatureDecision {
  if (['ACTIVE', 'CLOSED', 'CANCELED'].includes(contract.status))
    throw new ContractTransitionNotAllowedError()
  const party = contract.parties.find((candidate) => candidate.id === request.partyId)
  if (!party) throw new ContractPartyNotFoundError()
  if (party.signatureStatus === 'SIGNED') throw new ContractPartyAlreadySignedError()
  if (
    !contract.parties.some((candidate) => candidate.role === 'LANDLORD') ||
    !contract.parties.some((candidate) => candidate.role === 'RENTER')
  )
    throw new ContractTransitionNotAllowedError()
  const document = contract.documents.find((candidate) => candidate.id === request.documentId)
  if (!document) throw new ContractDocumentNotFoundError()
  if (
    !document.objectKey ||
    !document.sha256 ||
    !/^[a-f0-9]{64}$/.test(document.sha256) ||
    !document.sizeBytes ||
    document.sizeBytes > CONTRACT_DOCUMENT_MAX_BYTES
  )
    throw new ContractEvidenceRequiredError()
  if (document.contractRevision !== contract.dataRevision) throw new ContractDocumentOutdatedError()
  return { documentId: document.id, documentSha256: document.sha256 }
}

export function shouldActivateContract(
  signatureStatuses: (ContractSignatureState | null | undefined)[],
) {
  return signatureStatuses.every((status) => status === 'SIGNED')
}

export function assertPropertyFreeForActivation(context: { otherActiveContracts: number }) {
  if (context.otherActiveContracts > 0) throw new ContractPropertyHasActiveContractError()
}

export function planContractActivation<Amount>(
  contract: { amount: Amount; dueDay: number; startDate: Date; endDate: Date },
  property: { purpose: ActivationPropertyPurpose },
  now: Date,
): ContractActivationPlan<Amount> {
  const isRental = property.purpose === 'RENT'
  const dueDates = isRental
    ? computeRentDueDates(contract.dueDay, contract.startDate, contract.endDate, now)
    : [computeFirstDueDate(contract.dueDay, contract.startDate, now)]
  return {
    propertyStatus: isRental ? 'RENTED' : 'SOLD',
    charges: dueDates.map((dueDate) => ({ amount: contract.amount, dueDate })),
  }
}

export function importedContractActivatedAt(startDate: Date, now: Date): Date {
  const startedAt = middayInTimeZone(startDate)
  return startedAt < now ? startedAt : now
}

export function propertyStatusOnClosure(
  property: { purpose: ActivationPropertyPurpose; status: ActivationPropertyStatus } | null,
  context: { hasOtherActiveContracts: boolean },
): 'INACTIVE' | null {
  if (context.hasOtherActiveContracts || !property) return null
  return property.purpose === 'RENT' && property.status !== 'SOLD' ? 'INACTIVE' : null
}
