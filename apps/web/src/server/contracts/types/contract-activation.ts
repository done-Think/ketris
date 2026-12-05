import type { ContractStatus } from './contract'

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
export type ActivationPropertyStatus = 'DRAFT' | 'PUBLISHED' | 'RENTED' | 'SOLD' | 'INACTIVE'

export interface ContractActivationPlan<Amount> {
  propertyStatus: 'RENTED' | 'SOLD'
  firstCharge: { amount: Amount; dueDate: Date }
}
