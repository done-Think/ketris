import { ReviewNotFoundError, ReviewRateLimitedError } from '../../domain/errors'
import { authoredReviewQuery } from '../../domain/review-authorship'
import { changedReviewFields } from '../../domain/review-changes'
import { editableReviewCriteria } from '../../domain/review-criteria-rule'
import {
  assertReviewEditable,
  normalizeReviewComment,
  normalizeReviewScores,
} from '../../domain/review-policy'
import { editedReviewModeration } from '../../domain/review-visibility'
import type { ReviewView, UpdateReviewInput } from '../../types/review-application'
import type { ReviewAttemptLimiter } from '../ports/review-attempt-limiter.port'
import type { ReviewModerationNotifier } from '../ports/review-moderation-notifier.port'
import type { ReviewRepository } from '../ports/review-repository.port'
import { presentReview } from '../present-review'
import { announceReceivedReviews } from '../review-received-notices'

export class UpdateReviewUseCase {
  constructor(
    private readonly repository: ReviewRepository,
    private readonly limiter: ReviewAttemptLimiter,
    private readonly notifier: ReviewModerationNotifier,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: UpdateReviewInput): Promise<ReviewView> {
    if (!(await this.limiter.consume(input.actor.userId))) throw new ReviewRateLimitedError()

    const review = await this.repository.findAuthored(
      authoredReviewQuery(input.reviewId, input.actor),
    )
    if (!review) throw new ReviewNotFoundError()

    const now = this.now()
    assertReviewEditable(review.createdAt, now)
    const criteria = editableReviewCriteria(review)
    const scores = normalizeReviewScores(input.scores, criteria.required, criteria.optional)
    const comment =
      input.comment === undefined ? review.comment : normalizeReviewComment(input.comment)
    const changedFields = changedReviewFields(review, { scores, comment })
    if (changedFields.length === 0) return presentReview(review, now)
    const moderation = editedReviewModeration(review, comment, now)

    const updated = await this.repository.update({
      id: review.id,
      tenantId: review.tenantId,
      authorUserId: input.actor.userId,
      scores,
      comment,
      changedFields,
      moderation,
    })
    if (!updated) throw new ReviewNotFoundError()
    await announceReceivedReviews(this.notifier, [updated], () => review.receivedNoticeAt !== null)

    return presentReview(updated, now)
  }
}
