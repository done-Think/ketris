import type { ContractStatus } from './contract'
import type { $Enums } from '@prisma/client'

export type ContractSignatureState = 'PENDING' | 'SIGNED'

export interface ContractSignatureSubject {
  status: ContractStatus
  dataRevision: number
  parties: {
    id: string
    role: 'LANDLORD' | 'RENTER' | 'GUARANTOR'
    signatureStatus: ContractSignatureState | null | undefined
  }[]
  documents: {
    id: string
    objectKey: string | null
    sha256: string | null
    sizeBytes: number | null
    contractRevision: number | null
  }[]
}

export interface ManualSignatureRequest {
  partyId: string
  documentId: string
}

export interface ManualSignatureDecision {
  documentId: string
  documentSha256: string
}

export type ActivationPropertyPurpose = 'RENT' | 'SALE' | 'BOTH'
export type ActivationPropertyStatus = $Enums.PropertyStatus

export interface ContractActivationPlan<Amount> {
  propertyStatus: 'RENTED' | 'SOLD'
  /** One charge per due date: every monthly rent for a rental, a single one otherwise. */
  charges: { amount: Amount; dueDate: Date }[]
}
