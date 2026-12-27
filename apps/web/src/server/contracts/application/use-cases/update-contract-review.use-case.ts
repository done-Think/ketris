import { ReviewNotFoundError } from '@server/reviews/public/review-errors'

import type { ContractRatingInput, ReviewView } from '../../types/contract-review'
import { loadReviewedContract, reviewActorOf } from '../contract-review-context'
import type { ContractRepository } from '../ports/contract-repository.port'
import type { ContractReviews } from '../ports/contract-reviews.port'

export class UpdateContractReviewUseCase {
  constructor(
    private readonly repository: ContractRepository,
    private readonly reviews: ContractReviews,
  ) {}

  async execute(input: ContractRatingInput): Promise<ReviewView> {
    const contract = await loadReviewedContract(this.repository, input)
    const actor = reviewActorOf(input)
    const { review } = await this.reviews.find(actor, contract.id)
    if (!review) throw new ReviewNotFoundError()

    return this.reviews.update({
      actor,
      reviewId: review.id,
      scores: input.scores,
      comment: input.comment,
    })
  }
}
