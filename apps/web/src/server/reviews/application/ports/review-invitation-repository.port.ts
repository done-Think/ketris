import type { ReviewRecord } from '../../types/review-application'
import type {
  InvitationReviewsChange,
  InvitationReviewsCreation,
  NewReviewInvitation,
  RecentContactInvitationQuery,
  ReviewInvitationAccount,
  ReviewInvitationChange,
  ReviewInvitationRecord,
} from '../../types/review-invitation'

export interface ReviewInvitationRepository {
  findByVisit(tenantId: string, visitId: string): Promise<ReviewInvitationRecord | null>
  findByTokenHash(tokenHash: string): Promise<ReviewInvitationRecord | null>
  findAccountByEmail(tenantId: string, email: string): Promise<ReviewInvitationAccount | null>
  hasRecentForContact(query: RecentContactInvitationQuery): Promise<boolean>
  create(invitation: NewReviewInvitation): Promise<ReviewInvitationRecord>
  cancel(change: ReviewInvitationChange): Promise<boolean>
  restore(change: ReviewInvitationChange): Promise<boolean>
  createReviews(creation: InvitationReviewsCreation): Promise<ReviewRecord[]>
  updateReviews(change: InvitationReviewsChange): Promise<ReviewRecord[]>
}
