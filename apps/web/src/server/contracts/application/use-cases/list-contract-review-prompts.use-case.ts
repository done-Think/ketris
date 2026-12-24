import { isPropertyOwner } from '@server/auth/domain/roles'
import type { UserRole } from '@server/auth/domain/user.entity'
import { REVIEW_WINDOW_DAYS } from '@server/reviews/public/contract-review-period'

import type { ContractReviewPrompt } from '../../types/contract-review'
import type { ListContractReviewPromptsInput } from '../../types/use-case-inputs'
import {
  contractReviewPrompt,
  presentContractReview,
  reviewActorOf,
} from '../contract-review-context'
import { resolveContractReadScope } from '../../domain/contract-access-rules'
import type { ContractRepository } from '../ports/contract-repository.port'
import type { ContractReviewRepository } from '../ports/contract-review-repository.port'
import type { ContractReviews } from '../ports/contract-reviews.port'

const DAY_MS = 24 * 60 * 60 * 1000
const CONTRACT_REVIEWER_ROLES: readonly UserRole[] = ['RENTER', 'PROPERTY_OWNER', 'OWNER']

export class ListContractReviewPromptsUseCase {
  constructor(
    private readonly contracts: ContractRepository,
    private readonly reviewRepository: ContractReviewRepository,
    private readonly reviews: ContractReviews,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ListContractReviewPromptsInput): Promise<ContractReviewPrompt[]> {
    if (!CONTRACT_REVIEWER_ROLES.includes(input.actorRole)) return []

    const now = this.now()
    const contractIds = await this.reviewRepository.listReviewableContractIds({
      userId: input.actorId,
      tenantId: isPropertyOwner(input.actorRole) ? input.actorTenantId : null,
      closedSince: new Date(now.getTime() - (REVIEW_WINDOW_DAYS + 1) * DAY_MS),
    })
    const scope = resolveContractReadScope(input.actorTenantId, input.actorId, input.actorRole)
    const actor = reviewActorOf(input)

    const prompts = await Promise.all(
      contractIds.map(async (contractId) => {
        const contract = await this.contracts.findById(contractId, scope)
        if (!contract) return null
        const view = await this.reviews.find(actor, contract.id)
        return contractReviewPrompt(contract, presentContractReview(contract, actor, view, now))
      }),
    )
    return prompts.filter((prompt): prompt is ContractReviewPrompt => prompt !== null)
  }
}
