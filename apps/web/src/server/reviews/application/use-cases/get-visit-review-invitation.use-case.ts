import { invitationState, maskEmail } from '../../domain/review-invitation-policy'
import type { VisitReviewInvitationView } from '../../types/review-invitation'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'

export class GetVisitReviewInvitationUseCase {
  constructor(
    private readonly repository: ReviewInvitationRepository,
    private readonly tokens: ReviewInvitationTokens,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(tenantId: string, visitId: string): Promise<VisitReviewInvitationView | null> {
    const invitation = await this.repository.findByVisit(tenantId, visitId)
    if (!invitation) return null

    return {
      state: invitationState(invitation, this.now()),
      maskedEmail: maskEmail(invitation.email),
      phone: invitation.phone,
      token: this.tokens.issue(invitation.id).token,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    }
  }
}
