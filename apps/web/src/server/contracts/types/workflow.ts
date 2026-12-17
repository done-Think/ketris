import type { UserRole } from '@server/auth/domain/user.entity'
import type { ContractManageScope, NewContractParty } from './contract-entity'
import type {
  AdjustmentIndex,
  ContractGuaranteeType,
  ContractType,
  ContractStatus,
} from './contract'
import type { ContractAuditAction } from './audit'
import type { ContractActor } from './contract-entity'
import type { Contract } from '../domain/contract.entity'
import type { AppLocale } from '@/i18n/types/locale.types'

export interface ContractEditableState {
  status: ContractStatus
  parties: { signatureStatus: 'PENDING' | 'SIGNED' }[]
}

export interface ContractWorkflowScope extends ContractManageScope {
  tenantId: string
  actorId: string
}

export interface ContractMutationActor {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
  contractId: string
}

export interface ContractEditData {
  type: ContractType
  amount: number
  dueDay: number
  startDate: Date
  endDate: Date
  adjustmentIndex: AdjustmentIndex
  guaranteeType: ContractGuaranteeType
  notes: string | null
  lateFeeRate?: number | null
  monthlyInterestRate?: number | null
  parties: NewContractParty[]
}

export interface EditContractInput extends ContractMutationActor {
  data: ContractEditData
}

export interface ContractRentAdjustment {
  amount: number
  /** Calendar date from which the new rent is due. */
  effectiveFrom: Date
  reason: string | null
}

export interface AdjustContractRentInput extends ContractMutationActor, ContractRentAdjustment {
  locale: AppLocale
}

export interface ContractRentAdjustmentResult {
  contract: Contract
  previousAmount: number
  adjustedCharges: number
}

export interface ContractTransition {
  action: 'CANCEL' | 'CLOSE'
  reason: string
}

export interface TransitionContractInput extends ContractMutationActor, ContractTransition {}

export interface ContractManualSignatureEvidence {
  documentId: string
  clientIp: string | null
  userAgent: string | null
}

export interface ContractHistoryEntry {
  id: string
  action: ContractAuditAction
  actor: ContractActor | null
  actorType: 'USER' | 'SYSTEM'
  changedFields: string[]
  fromStatus: ContractStatus | null
  toStatus: ContractStatus | null
  reason: string | null
  documentId: string | null
  createdAt: Date
}

export interface ContractHistoryPage {
  items: ContractHistoryEntry[]
  totalCount: number
  page: number
  pageSize: number
}

export interface ListContractHistoryInput extends ContractMutationActor {
  page: number
  pageSize: number
}

export type ContractAmendmentKind = 'RENEWAL' | 'AMENDMENT' | 'TERMINATION'

/** What the contract holds at one point of its life; stored before and after each change. */
export type ContractVersionSnapshot = {
  amount: number
  dueDay: number
  endDate: string
  guaranteeType: ContractGuaranteeType
  notes: string | null
  status: ContractStatus
}

export interface ContractRenewal {
  /** New last day of the contract. */
  endDate: Date
  /** New rent for the extended period; null keeps the current one. */
  amount: number | null
  reason: string | null
}

export interface ContractAmendment {
  amount: number | null
  /** Calendar date from which the new rent is due; required when the amount changes. */
  effectiveFrom: Date | null
  guaranteeType: ContractGuaranteeType | null
  notes: string | null
  /** Signed amendment document already attached to the contract. */
  documentId: string | null
  reason: string
}

export interface ContractTermination {
  exitDate: Date
  reason: string
  /** Months of rent of the contractual penalty before applying the proportion; defaults to 3. */
  penaltyMonths: number
  chargePenalty: boolean
}

export interface RenewContractInput extends ContractMutationActor, ContractRenewal {}
export interface AmendContractInput extends ContractMutationActor, ContractAmendment {}
export interface TerminateContractInput
  extends ContractMutationActor, Omit<ContractTermination, 'penaltyMonths'> {
  penaltyMonths: number | null
}

export interface ContractLifecycleResult {
  contract: Contract
  version: number
  /** Rent charges created (renewal), changed (amendment) or canceled (termination). */
  affectedCharges: number
  penaltyAmount: number | null
  /** True when the exit date is still ahead and the contract closes on that day. */
  closureScheduled: boolean
}

export interface ContractVersionEntry {
  id: string
  version: number
  kind: ContractAmendmentKind
  effectiveDate: Date
  reason: string | null
  before: ContractVersionSnapshot
  after: ContractVersionSnapshot
  penaltyAmount: number | null
  documentId: string | null
  actor: ContractActor | null
  createdAt: Date
}

export interface ContractExpiryNoticeDue {
  tenantId: string
  contractId: string
  endDate: Date
  daysBefore: number
}

export type ListContractVersionsInput = ContractMutationActor
