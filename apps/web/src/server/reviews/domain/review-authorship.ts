import type { AuthoredReviewQuery, ReviewActor } from '../types/review-application'

export function authoredReviewQuery(reviewId: string, actor: ReviewActor): AuthoredReviewQuery {
  return {
    reviewId,
    authorUserId: actor.userId,
    tenantId: actor.role === 'RENTER' ? null : actor.tenantId,
  }
}
