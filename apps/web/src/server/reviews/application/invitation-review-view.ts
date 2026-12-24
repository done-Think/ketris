import { VISIT_REVIEW_CRITERIA } from '@shared/contracts/reviews/visit-review'

import {
  canEditInvitationReviews,
  invitationEditDeadline,
  invitationState,
} from '../domain/review-invitation-policy'
import { combinedModerationStatus, isLockedByModeration } from '../domain/review-visibility'
import type { ReviewRecord } from '../types/review-application'
import type {
  InvitationReviewView,
  ReviewInvitationRecord,
  VisitReviewSubjectType,
} from '../types/review-invitation'

export function invitationReviewOf(
  invitation: ReviewInvitationRecord,
  subjectType: VisitReviewSubjectType,
): ReviewRecord | null {
  return invitation.reviews.find(({ subject }) => subject.type === subjectType) ?? null
}

export function presentInvitationReview(
  invitation: ReviewInvitationRecord,
  now: Date,
): InvitationReviewView {
  const state = invitationState(invitation, now)
  const visible = state === 'REVIEWED'
  const broker = visible ? invitationReviewOf(invitation, 'BROKER') : null
  const agency = visible ? invitationReviewOf(invitation, 'AGENCY') : null
  const shown = visible ? invitation.reviews : []

  return {
    state,
    recipientName: invitation.recipientName,
    propertyLabel: invitation.propertyLabel,
    visitAt: invitation.visitAt,
    reviewableUntil: invitation.expiresAt,
    editableUntil: visible ? invitationEditDeadline(invitation) : null,
    canEdit:
      canEditInvitationReviews(invitation, now) && !invitation.reviews.some(isLockedByModeration),
    criteria: { broker: VISIT_REVIEW_CRITERIA.BROKER, agency: VISIT_REVIEW_CRITERIA.AGENCY },
    broker: { name: invitation.brokerName, reviewScores: broker?.scores ?? null },
    agency: { name: invitation.agencyName, reviewScores: agency?.scores ?? null },
    comment: broker?.comment ?? agency?.comment ?? null,
    commentPublic:
      invitation.reviews.length === 0 ||
      invitation.reviews.some(({ commentVisibility }) => commentVisibility === 'PUBLIC'),
    moderationStatus: combinedModerationStatus(
      shown.map(({ moderationStatus }) => moderationStatus),
    ),
  }
}
