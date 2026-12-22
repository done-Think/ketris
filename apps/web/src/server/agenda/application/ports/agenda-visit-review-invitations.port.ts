import type {
  VisitReviewInvitationChange,
  VisitReviewInvitationRequest,
  VisitReviewInvitationView,
} from '../../types/visit-review-invitation'

export interface AgendaVisitReviewInvitations {
  issue(request: VisitReviewInvitationRequest): Promise<void>
  cancel(change: VisitReviewInvitationChange): Promise<void>
  find(tenantId: string, visitId: string): Promise<VisitReviewInvitationView | null>
}
