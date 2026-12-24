import { reviewEditDeadline } from '../domain/review-policy'
import { singleReviewScore } from '../domain/review-rating'
import { isLockedByModeration } from '../domain/review-visibility'
import type { ReviewRecord, ReviewView } from '../types/review-application'

export function presentReview(review: ReviewRecord, now: Date): ReviewView {
  const editableUntil = reviewEditDeadline(review.createdAt)
  return {
    id: review.id,
    subject: review.subject,
    source: review.source,
    status: review.status,
    score: singleReviewScore(review.scores),
    scores: review.scores,
    comment: review.comment,
    commentPublic: review.commentVisibility === 'PUBLIC',
    moderationStatus: review.moderationStatus,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    editableUntil,
    canEdit: now < editableUntil && !isLockedByModeration(review),
  }
}
