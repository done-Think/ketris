import type {
  ContractReviewCandidate,
  ContractReviewNoticeDue,
  ReviewableContractsQuery,
} from '../../types/contract-review'

export interface ContractReviewRepository {
  listReviewableContractIds(query: ReviewableContractsQuery): Promise<string[]>
  listNoticeCandidates(closedSince: Date): Promise<ContractReviewCandidate[]>
  claimNotice(notice: ContractReviewNoticeDue): Promise<boolean>
}
