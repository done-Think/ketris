import type { ReviewInvitationToken } from '../../types/review-invitation'

export interface ReviewInvitationTokens {
  issue(invitationId: string): ReviewInvitationToken
  hash(token: string): string
}
