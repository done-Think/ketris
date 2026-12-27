import { VISIT_REVIEW_CRITERIA } from '@shared/contracts/reviews/visit-review'

import {
  ReviewAlreadyExistsError,
  ReviewInvitationNotFoundError,
  ReviewRateLimitedError,
  ReviewWindowClosedError,
} from '../../domain/errors'
import { invitationState } from '../../domain/review-invitation-policy'
import { normalizeReviewComment, normalizeReviewScores } from '../../domain/review-policy'
import { newReviewModeration } from '../../domain/review-visibility'
import type { InvitationReviewInput, InvitationReviewView } from '../../types/review-invitation'
import { presentInvitationReview } from '../invitation-review-view'
import type { ReviewAttemptLimiter } from '../ports/review-attempt-limiter.port'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'
import type { ReviewModerationNotifier } from '../ports/review-moderation-notifier.port'
import { announceReceivedReviews } from '../review-received-notices'

export class SubmitInvitationReviewUseCase {
  constructor(
    private readonly repository: ReviewInvitationRepository,
    private readonly tokens: ReviewInvitationTokens,
    private readonly limiter: ReviewAttemptLimiter,
    private readonly notifier: ReviewModerationNotifier,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: InvitationReviewInput): Promise<InvitationReviewView> {
    const invitation = await this.repository.findByTokenHash(this.tokens.hash(input.token))
    if (!invitation) throw new ReviewInvitationNotFoundError()
    if (!(await this.limiter.consume(`invitation:${invitation.id}`)))
      throw new ReviewRateLimitedError()

    const now = this.now()
    const state = invitationState(invitation, now)
    if (state === 'REVIEWED') throw new ReviewAlreadyExistsError()
    if (state === 'CLOSED') throw new ReviewWindowClosedError()

    const brokerScores = normalizeReviewScores(input.broker, VISIT_REVIEW_CRITERIA.BROKER)
    const agencyScores = normalizeReviewScores(input.agency, VISIT_REVIEW_CRITERIA.AGENCY)
    const comment = normalizeReviewComment(input.comment)

    const reviews = await this.repository.createReviews({
      invitation,
      comment,
      moderation: newReviewModeration('AGENCY', comment, now),
      reviews: [
        { subjectType: 'BROKER', subjectId: invitation.brokerId, scores: brokerScores },
        { subjectType: 'AGENCY', subjectId: invitation.tenantId, scores: agencyScores },
      ],
    })
    await announceReceivedReviews(this.notifier, reviews)

    return presentInvitationReview({ ...invitation, reviews }, now)
  }
}
