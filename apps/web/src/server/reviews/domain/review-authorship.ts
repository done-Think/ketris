import type {
  AuthoredReviewQuery,
  ReviewActor,
  ReviewAuthorScope,
} from '../types/review-application'

export function reviewAuthorScope(actor: ReviewActor): ReviewAuthorScope {
  return {
    authorUserId: actor.userId,
    tenantId: actor.role === 'RENTER' ? null : actor.tenantId,
  }
}

export function authoredReviewQuery(reviewId: string, actor: ReviewActor): AuthoredReviewQuery {
  return { reviewId, ...reviewAuthorScope(actor) }
}
