import type { ContractRatingInput, ReviewView } from '../../types/contract-review'
import { loadReviewedContract, reviewActorOf } from '../contract-review-context'
import type { ContractRepository } from '../ports/contract-repository.port'
import type { ContractReviews } from '../ports/contract-reviews.port'

export class RateContractUseCase {
  constructor(
    private readonly repository: ContractRepository,
    private readonly reviews: ContractReviews,
  ) {}

  async execute(input: ContractRatingInput): Promise<ReviewView> {
    const contract = await loadReviewedContract(this.repository, input)
    return this.reviews.create({
      actor: reviewActorOf(input),
      contractId: contract.id,
      scores: input.scores,
      comment: input.comment,
    })
  }
}
