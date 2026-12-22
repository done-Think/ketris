import { ReviewInvitationNotFoundError } from '../../domain/errors'
import type { InvitationReviewView } from '../../types/review-invitation'
import { presentInvitationReview } from '../invitation-review-view'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'

export class GetInvitationReviewUseCase {
  constructor(
    private readonly repository: ReviewInvitationRepository,
    private readonly tokens: ReviewInvitationTokens,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(token: string): Promise<InvitationReviewView> {
    const invitation = await this.repository.findByTokenHash(this.tokens.hash(token))
    if (!invitation) throw new ReviewInvitationNotFoundError()

    return presentInvitationReview(invitation, this.now())
  }
}
