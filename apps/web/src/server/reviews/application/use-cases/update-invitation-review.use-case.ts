import { VISIT_REVIEW_CRITERIA } from '@shared/contracts/reviews/visit-review'

import {
  ReviewEditWindowClosedError,
  ReviewInvitationNotFoundError,
  ReviewNotFoundError,
  ReviewRateLimitedError,
} from '../../domain/errors'
import { canEditInvitationReviews } from '../../domain/review-invitation-policy'
import { normalizeReviewComment, normalizeReviewScores } from '../../domain/review-policy'
import type { InvitationReviewInput, InvitationReviewView } from '../../types/review-invitation'
import { invitationReviewOf, presentInvitationReview } from '../invitation-review-view'
import type { ReviewAttemptLimiter } from '../ports/review-attempt-limiter.port'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'

export class UpdateInvitationReviewUseCase {
  constructor(
    private readonly repository: ReviewInvitationRepository,
    private readonly tokens: ReviewInvitationTokens,
    private readonly limiter: ReviewAttemptLimiter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: InvitationReviewInput): Promise<InvitationReviewView> {
    const invitation = await this.repository.findByTokenHash(this.tokens.hash(input.token))
    if (!invitation) throw new ReviewInvitationNotFoundError()
    if (!(await this.limiter.consume(`invitation:${invitation.id}`)))
      throw new ReviewRateLimitedError()

    const broker = invitationReviewOf(invitation, 'BROKER')
    const agency = invitationReviewOf(invitation, 'AGENCY')
    if (!broker || !agency) throw new ReviewNotFoundError()
    if (!canEditInvitationReviews(invitation, this.now())) throw new ReviewEditWindowClosedError()

    const reviews = await this.repository.updateReviews({
      invitation,
      comment: normalizeReviewComment(input.comment),
      reviews: [
        {
          id: broker.id,
          scores: normalizeReviewScores(input.broker, VISIT_REVIEW_CRITERIA.BROKER),
        },
        {
          id: agency.id,
          scores: normalizeReviewScores(input.agency, VISIT_REVIEW_CRITERIA.AGENCY),
        },
      ],
    })

    return presentInvitationReview({ ...invitation, reviews }, this.now())
  }
}
