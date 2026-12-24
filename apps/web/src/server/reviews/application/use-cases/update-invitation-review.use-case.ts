import { VISIT_REVIEW_CRITERIA } from '@shared/contracts/reviews/visit-review'

import {
  ReviewEditWindowClosedError,
  ReviewInvitationNotFoundError,
  ReviewNotFoundError,
  ReviewRateLimitedError,
} from '../../domain/errors'
import { canEditInvitationReviews } from '../../domain/review-invitation-policy'
import { normalizeReviewComment, normalizeReviewScores } from '../../domain/review-policy'
import { editedReviewModeration } from '../../domain/review-visibility'
import type { InvitationReviewInput, InvitationReviewView } from '../../types/review-invitation'
import { invitationReviewOf, presentInvitationReview } from '../invitation-review-view'
import type { ReviewAttemptLimiter } from '../ports/review-attempt-limiter.port'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'
import type { ReviewInvitationTokens } from '../ports/review-invitation-tokens.port'
import type { ReviewModerationNotifier } from '../ports/review-moderation-notifier.port'
import { announceReceivedReviews } from '../review-received-notices'

export class UpdateInvitationReviewUseCase {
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

    const broker = invitationReviewOf(invitation, 'BROKER')
    const agency = invitationReviewOf(invitation, 'AGENCY')
    if (!broker || !agency) throw new ReviewNotFoundError()
    const now = this.now()
    if (!canEditInvitationReviews(invitation, now)) throw new ReviewEditWindowClosedError()

    const comment = normalizeReviewComment(input.comment)
    const reviews = await this.repository.updateReviews({
      invitation,
      comment,
      reviews: [
        {
          id: broker.id,
          scores: normalizeReviewScores(input.broker, VISIT_REVIEW_CRITERIA.BROKER),
          moderation: editedReviewModeration(broker, comment, now),
        },
        {
          id: agency.id,
          scores: normalizeReviewScores(input.agency, VISIT_REVIEW_CRITERIA.AGENCY),
          moderation: editedReviewModeration(agency, comment, now),
        },
      ],
    })
    const noticed = new Set(
      invitation.reviews
        .filter(({ receivedNoticeAt }) => receivedNoticeAt !== null)
        .map(({ id }) => id),
    )
    await announceReceivedReviews(this.notifier, reviews, ({ id }) => noticed.has(id))

    return presentInvitationReview({ ...invitation, reviews }, now)
  }
}
