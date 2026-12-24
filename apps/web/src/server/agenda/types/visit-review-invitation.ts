import type {
  VisitReviewInvitationRequest,
  VisitReviewInvitationView,
} from '@server/reviews/public/reviews-container'

export type { VisitReviewInvitationRequest, VisitReviewInvitationView }

export interface VisitReviewInvitationChange {
  tenantId: string
  visitId: string
  actorUserId: string
}
