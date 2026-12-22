import { reviewEditDeadline } from '../domain/review-policy'
import { reviewHeadlineScores } from '../domain/review-headline'
import { rateReviews } from '../domain/review-rating'
import type { ReviewRecord, ReviewView } from '../types/review-application'

export function presentReview(review: ReviewRecord): ReviewView {
  return {
    id: review.id,
    subject: review.subject,
    source: review.source,
    status: review.status,
    score: rateReviews([reviewHeadlineScores(review.scores)]).average,
    scores: review.scores,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    editableUntil: reviewEditDeadline(review.createdAt),
  }
}
