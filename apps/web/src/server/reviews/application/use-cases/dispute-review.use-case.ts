import { assertCanDispute } from '../../domain/review-response-policy'
import type { ReviewDisputeInput, ReviewDisputeView } from '../../types/review-moderation'
import type { ReviewResponseRepository } from '../ports/review-response-repository.port'
import { presentDispute } from '../present-received-review'

export class DisputeReviewUseCase {
  constructor(private readonly repository: ReviewResponseRepository) {}

  async execute(input: ReviewDisputeInput): Promise<ReviewDisputeView> {
    const review = await this.repository.findReceived(input.actor.tenantId, input.reviewId)
    assertCanDispute(input.actor, review)

    const dispute = await this.repository.createDispute({
      tenantId: review.tenantId,
      reviewId: review.id,
      requestedById: input.actor.userId,
      reason: input.reason,
      details: input.details,
    })
    return presentDispute(dispute)
  }
}
