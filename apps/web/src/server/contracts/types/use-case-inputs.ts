import type { UserRole } from '@server/auth/domain/user.entity'
import type { ContractManualSignatureEvidence } from './workflow'
import type { ContractListFilters, NewContractParty } from './contract-entity'
import type { AdjustmentIndex, ContractGuaranteeType, ContractType } from './contract'

export interface CreateContractFromOpportunityInput {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  opportunityId: string
  amount?: number
  type: ContractType
  dueDay: number
  startDate: Date
  endDate: Date
  adjustmentIndex: AdjustmentIndex
  guaranteeType: ContractGuaranteeType
  notes: string | null
  lateFeeRate?: number | null
  monthlyInterestRate?: number | null
  owner: Omit<NewContractParty, 'role'>
  tenant: Omit<NewContractParty, 'role'>
  guarantor: Omit<NewContractParty, 'role'> | null
}

export interface ImportActiveContractInput extends Omit<
  CreateContractFromOpportunityInput,
  'opportunityId' | 'amount'
> {
  propertyId: string
  amount: number
}

export interface GetContractInput {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  contractId: string
}

export type ListContractReviewPromptsInput = Omit<GetContractInput, 'contractId'>

export interface ListContractsInput extends ContractListFilters {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
}

export interface SignContractPartyInput extends ContractManualSignatureEvidence {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  contractId: string
  partyId: string
}
