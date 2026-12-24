import { REVIEW_SCORE_MAX, REVIEW_SCORE_MIN } from '@shared/contracts/reviews/review-limits'

import type {
  InvitationReview,
  InvitationReviewRequest,
  VisitReviewFormValues,
} from '../types/visit-review'

export function firstReviewScore(
  scores: InvitationReview['broker']['reviewScores'],
): number | null {
  return scores?.[0]?.score ?? null
}

export function parseInitialScore(value: string | null): number | null {
  const score = Number(value)
  return Number.isInteger(score) && score >= REVIEW_SCORE_MIN && score <= REVIEW_SCORE_MAX
    ? score
    : null
}

export function toInvitationReviewRequest(
  review: InvitationReview,
  values: VisitReviewFormValues,
): InvitationReviewRequest {
  const comment = values.comment.trim()
  return {
    broker: review.criteria.broker.map((criterion) => ({ criterion, score: values.broker })),
    agency: review.criteria.agency.map((criterion) => ({ criterion, score: values.agency })),
    comment: comment || null,
  }
}

export function lockedByModeration(
  review: Pick<InvitationReview, 'state' | 'canEdit' | 'editableUntil' | 'moderationStatus'>,
  now: Date,
): boolean {
  return (
    !review.canEdit &&
    review.state === 'REVIEWED' &&
    review.editableUntil !== null &&
    now < new Date(review.editableUntil) &&
    review.moderationStatus !== 'PENDING'
  )
}
