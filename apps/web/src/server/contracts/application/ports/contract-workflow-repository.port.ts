import type { Contract } from '../../domain/contract.entity'
import type { ContractReadScope } from '../../types/contract-entity'
import type {
  ContractAmendment,
  ContractEditData,
  ContractExpiryNoticeDue,
  ContractLifecycleResult,
  ContractRenewal,
  ContractTermination,
  ContractVersionEntry,
  ContractHistoryPage,
  ContractRentAdjustment,
  ContractRentAdjustmentResult,
  ContractTransition,
  ContractWorkflowScope,
} from '../../types/workflow'

export interface ContractWorkflowRepository {
  edit(contractId: string, scope: ContractWorkflowScope, data: ContractEditData): Promise<Contract>
  transition(
    contractId: string,
    scope: ContractWorkflowScope,
    transition: ContractTransition,
  ): Promise<Contract>
  adjustRent(
    contractId: string,
    scope: ContractWorkflowScope,
    adjustment: ContractRentAdjustment,
  ): Promise<ContractRentAdjustmentResult>
  renew(
    contractId: string,
    scope: ContractWorkflowScope,
    renewal: ContractRenewal,
  ): Promise<ContractLifecycleResult>
  amend(
    contractId: string,
    scope: ContractWorkflowScope,
    amendment: ContractAmendment,
  ): Promise<ContractLifecycleResult>
  terminate(
    contractId: string,
    scope: ContractWorkflowScope,
    termination: ContractTermination,
  ): Promise<ContractLifecycleResult>
  versions(contractId: string, scope: ContractReadScope): Promise<ContractVersionEntry[]>
  /** Closes the contracts whose agreed exit date arrived; returns how many were closed. */
  closeScheduledExits(today: Date): Promise<number>
  /** Active contracts that crossed a 90, 60 or 30 day threshold and were not warned about it yet. */
  expiryNoticesDue(today: Date): Promise<ContractExpiryNoticeDue[]>
  markExpiryNoticeSent(notice: ContractExpiryNoticeDue): Promise<boolean>
  history(
    contractId: string,
    scope: ContractReadScope,
    page: number,
    pageSize: number,
  ): Promise<ContractHistoryPage>
}
