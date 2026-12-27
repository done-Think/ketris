import { assertCanCreateReply, filterReviewReply } from '../../domain/review-response-policy'
import type { ReviewReplyInput, ReviewReplyView } from '../../types/review-moderation'
import type { ReviewResponseRepository } from '../ports/review-response-repository.port'
import { presentReply } from '../present-received-review'

export class ReplyToReviewUseCase {
  constructor(private readonly repository: ReviewResponseRepository) {}

  async execute(input: ReviewReplyInput): Promise<ReviewReplyView> {
    const review = await this.repository.findReceived(input.actor.tenantId, input.reviewId)
    assertCanCreateReply(input.actor, review)

    const reply = await this.repository.createReply({
      tenantId: review.tenantId,
      reviewId: review.id,
      authorUserId: input.actor.userId,
      body: input.body,
      ...filterReviewReply(input.body),
    })
    return presentReply(reply)
  }
}
