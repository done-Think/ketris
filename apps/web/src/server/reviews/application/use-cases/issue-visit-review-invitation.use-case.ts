import {
  contactCooldownStart,
  invitationContactKey,
  invitationExpiry,
  isSelfInvitation,
  isVisitTooOldToInvite,
  normalizeInvitationEmail,
} from '../../domain/review-invitation-policy'
import type {
  ReviewInvitationRecord,
  VisitReviewInvitationRequest,
} from '../../types/review-invitation'
import type { ReviewInvitationNotifier } from '../ports/review-invitation-notifier.port'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'

export class IssueVisitReviewInvitationUseCase {
  constructor(
    private readonly repository: ReviewInvitationRepository,
    private readonly tokens: ReviewInvitationTokens,
    private readonly notifier: ReviewInvitationNotifier,
    private readonly newId: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(request: VisitReviewInvitationRequest): Promise<ReviewInvitationRecord | null> {
    const existing = await this.repository.findByVisit(request.tenantId, request.visitId)
    if (existing) return this.reopen(existing, request)

    const now = this.now()
    if (isVisitTooOldToInvite(request.visitAt, now)) return null

    const email = normalizeInvitationEmail(request.email)
    const contactKey = invitationContactKey(email, request.phone)
    if (!contactKey) return null

    const account = email ? await this.repository.findAccountByEmail(request.tenantId, email) : null
    if (isSelfInvitation(account)) return null

    const recentlyInvited = await this.repository.hasRecentForContact({
      tenantId: request.tenantId,
      brokerId: request.brokerId,
      contactKey,
      since: contactCooldownStart(now),
    })
    if (recentlyInvited) return null

    const id = this.newId()
    const { token, tokenHash } = this.tokens.issue(id)
    const invitation = await this.repository.create({
      id,
      tenantId: request.tenantId,
      visitId: request.visitId,
      brokerId: request.brokerId,
      recipientUserId: account?.id ?? null,
      recipientName: request.recipientName.trim(),
      email,
      phone: request.phone,
      contactKey,
      propertyLabel: request.propertyLabel,
      tokenHash,
      visitAt: request.visitAt,
      expiresAt: invitationExpiry(now),
      createdById: request.actorUserId,
    })
    if (invitation.id === id && email) await this.notifier.invited(id, token)

    return invitation
  }

  private async reopen(
    invitation: ReviewInvitationRecord,
    request: VisitReviewInvitationRequest,
  ): Promise<ReviewInvitationRecord> {
    if (!invitation.canceledAt) return invitation

    await this.repository.restore({
      tenantId: request.tenantId,
      visitId: request.visitId,
      actorUserId: request.actorUserId,
    })
    return (await this.repository.findByVisit(request.tenantId, request.visitId)) ?? invitation
  }
}
