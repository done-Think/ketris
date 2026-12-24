import 'server-only'

import { randomUUID } from 'node:crypto'

import { notificationEvents } from '@server/notifications/public/notify'

import type { ReviewSourceGateway } from './application/ports/review-source-gateway.port'
import { CreateReviewUseCase } from './application/use-cases/create-review.use-case'
import { GetSourceReviewUseCase } from './application/use-cases/get-source-review.use-case'
import { GetPublicReviewRatingsUseCase } from './application/use-cases/get-public-review-ratings.use-case'
import { GetTenantReviewSummariesUseCase } from './application/use-cases/get-tenant-review-summaries.use-case'
import { GetTenantReviewRatingsUseCase } from './application/use-cases/get-tenant-review-ratings.use-case'
import { ListSubjectReviewAveragesUseCase } from './application/use-cases/list-subject-review-averages.use-case'
import { ListReviewCommentsUseCase } from './application/use-cases/list-review-comments.use-case'
import { UpdateReviewUseCase } from './application/use-cases/update-review.use-case'
import { CancelVisitReviewInvitationUseCase } from './application/use-cases/cancel-visit-review-invitation.use-case'
import { GetInvitationReviewUseCase } from './application/use-cases/get-invitation-review.use-case'
import { GetMarketplaceRatingsUseCase } from './application/use-cases/get-marketplace-ratings.use-case'
import { GetPublicReviewSummaryUseCase } from './application/use-cases/get-public-review-summary.use-case'
import { GetVisitReviewInvitationUseCase } from './application/use-cases/get-visit-review-invitation.use-case'
import { IssueVisitReviewInvitationUseCase } from './application/use-cases/issue-visit-review-invitation.use-case'
import { SubmitInvitationReviewUseCase } from './application/use-cases/submit-invitation-review.use-case'
import { UpdateInvitationReviewUseCase } from './application/use-cases/update-invitation-review.use-case'
import type { ReviewInvitationNotifier } from './application/ports/review-invitation-notifier.port'
import type { ReviewModerationNotifier } from './application/ports/review-moderation-notifier.port'
import { HmacReviewInvitationTokens } from './infrastructure/hmac-review-invitation-tokens'
import { PrismaReviewInvitationRepository } from './infrastructure/prisma-review-invitation.repository'
import { PrismaReviewRepository } from './infrastructure/prisma-review.repository'
import { RateLimitReviewAttemptLimiter } from './infrastructure/rate-limit-review-attempt-limiter'

const repository = new PrismaReviewRepository()
const limiter = new RateLimitReviewAttemptLimiter()
const invitations = new PrismaReviewInvitationRepository()
const invitationTokens = new HmacReviewInvitationTokens()
const invitationNotifier: ReviewInvitationNotifier = {
  invited: (invitationId, token) => notificationEvents.reviewInvitation(invitationId, token),
}
const moderationNotifier: ReviewModerationNotifier = {
  reviewReceived: (event) => notificationEvents.reviewReceived(event),
  disputeDecided: (event) => notificationEvents.reviewDisputeDecided(event),
  reviewModerated: (event) => notificationEvents.reviewModerated(event),
}

export const reviewsContainer = {
  createReviewUseCase: (sources: readonly ReviewSourceGateway[]) =>
    new CreateReviewUseCase(repository, sources, limiter, moderationNotifier),
  getSourceReviewUseCase: (sources: readonly ReviewSourceGateway[]) =>
    new GetSourceReviewUseCase(repository, sources),
  updateReviewUseCase: new UpdateReviewUseCase(repository, limiter, moderationNotifier),
  getTenantReviewRatingsUseCase: new GetTenantReviewRatingsUseCase(repository),
  getTenantReviewSummariesUseCase: new GetTenantReviewSummariesUseCase(repository),
  getPublicReviewRatingsUseCase: new GetPublicReviewRatingsUseCase(repository),
  listReviewCommentsUseCase: new ListReviewCommentsUseCase(repository),
  listSubjectReviewAveragesUseCase: new ListSubjectReviewAveragesUseCase(repository),
  getMarketplaceRatingsUseCase: new GetMarketplaceRatingsUseCase(repository),
  getPublicReviewSummaryUseCase: new GetPublicReviewSummaryUseCase(repository),
  issueVisitReviewInvitationUseCase: new IssueVisitReviewInvitationUseCase(
    invitations,
    invitationTokens,
    invitationNotifier,
    randomUUID,
  ),
  cancelVisitReviewInvitationUseCase: new CancelVisitReviewInvitationUseCase(invitations),
  getVisitReviewInvitationUseCase: new GetVisitReviewInvitationUseCase(
    invitations,
    invitationTokens,
  ),
  getInvitationReviewUseCase: new GetInvitationReviewUseCase(invitations, invitationTokens),
  submitInvitationReviewUseCase: new SubmitInvitationReviewUseCase(
    invitations,
    invitationTokens,
    limiter,
    moderationNotifier,
  ),
  updateInvitationReviewUseCase: new UpdateInvitationReviewUseCase(
    invitations,
    invitationTokens,
    limiter,
    moderationNotifier,
  ),
}
