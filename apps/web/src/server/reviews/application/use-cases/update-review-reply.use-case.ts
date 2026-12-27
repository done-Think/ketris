import { ReviewLockedByModerationError } from '../../domain/errors'
import { assertCanEditReply, filterReviewReply } from '../../domain/review-response-policy'
import type { ReviewReplyInput, ReviewReplyView } from '../../types/review-moderation'
import type { ReviewResponseRepository } from '../ports/review-response-repository.port'
import { presentReply } from '../present-received-review'

export class UpdateReviewReplyUseCase {
  constructor(
    private readonly repository: ReviewResponseRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ReviewReplyInput): Promise<ReviewReplyView> {
    const review = await this.repository.findReceived(input.actor.tenantId, input.reviewId)
    assertCanEditReply(input.actor, review, this.now())
    if (review.reply.body === input.body) return presentReply(review.reply)

    const reply = await this.repository.updateReply({
      tenantId: review.tenantId,
      reviewId: review.id,
      updatedById: input.actor.userId,
      body: input.body,
      ...filterReviewReply(input.body),
    })
    if (!reply) throw new ReviewLockedByModerationError()
    return presentReply(reply)
  }
}
