import type { ContractReviewView } from '../../types/contract-review'
import type { GetContractInput } from '../../types/use-case-inputs'
import {
  loadReviewedContract,
  presentContractReview,
  reviewActorOf,
} from '../contract-review-context'
import type { ContractRepository } from '../ports/contract-repository.port'
import type { ContractReviews } from '../ports/contract-reviews.port'

export class GetContractReviewUseCase {
  constructor(
    private readonly repository: ContractRepository,
    private readonly reviews: ContractReviews,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: GetContractInput): Promise<ContractReviewView> {
    const contract = await loadReviewedContract(this.repository, input)
    const actor = reviewActorOf(input)
    const view = await this.reviews.find(actor, contract.id)
    return presentContractReview(contract, actor, view, this.now())
  }
}
