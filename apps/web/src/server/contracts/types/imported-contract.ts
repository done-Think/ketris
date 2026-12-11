import type { NewContractParty } from './contract-entity'

export interface ImportedContractOrigin {
  tenantId: string
  actorId: string
  propertyId: string
  amount: number
  renter: Omit<NewContractParty, 'role'>
  importedAt: Date
}
