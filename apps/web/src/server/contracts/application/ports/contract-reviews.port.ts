import type {
  ContractReviewChange,
  ContractReviewCreation,
  ReviewActor,
  ReviewView,
  SourceReviewView,
} from '../../types/contract-review'

export interface ContractReviews {
  find(actor: ReviewActor, contractId: string): Promise<SourceReviewView>
  create(review: ContractReviewCreation): Promise<ReviewView>
  update(change: ContractReviewChange): Promise<ReviewView>
}
