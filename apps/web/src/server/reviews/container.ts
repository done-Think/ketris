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
import { DecideReviewModerationUseCase } from './application/use-cases/decide-review-moderation.use-case'
import { DisputeReviewUseCase } from './application/use-cases/dispute-review.use-case'
import { FindPublicCommentSubjectUseCase } from './application/use-cases/find-public-comment-subject.use-case'
import { GetReviewModerationDetailUseCase } from './application/use-cases/get-review-moderation-detail.use-case'
import { GetReviewModerationSummaryUseCase } from './application/use-cases/get-review-moderation-summary.use-case'
import { ListPublicReviewCommentsUseCase } from './application/use-cases/list-public-review-comments.use-case'
import { ListReceivedReviewsUseCase } from './application/use-cases/list-received-reviews.use-case'
import { ListReviewModerationQueueUseCase } from './application/use-cases/list-review-moderation-queue.use-case'
import { ReplyToReviewUseCase } from './application/use-cases/reply-to-review.use-case'
import { ReportReviewCommentUseCase } from './application/use-cases/report-review-comment.use-case'
import { UpdateReviewReplyUseCase } from './application/use-cases/update-review-reply.use-case'
import { HashedReviewReporterKeys } from './infrastructure/hashed-review-reporter-keys'
import { PrismaReviewModerationRepository } from './infrastructure/prisma-review-moderation.repository'
import { PrismaReviewResponseRepository } from './infrastructure/prisma-review-response.repository'
import { RateLimitReviewReportLimiter } from './infrastructure/rate-limit-review-report-limiter'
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
const responses = new PrismaReviewResponseRepository()
const moderation = new PrismaReviewModerationRepository()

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
  listReceivedReviewsUseCase: new ListReceivedReviewsUseCase(responses),
  replyToReviewUseCase: new ReplyToReviewUseCase(responses),
  updateReviewReplyUseCase: new UpdateReviewReplyUseCase(responses),
  disputeReviewUseCase: new DisputeReviewUseCase(responses),
  listPublicReviewCommentsUseCase: new ListPublicReviewCommentsUseCase(responses),
  findPublicCommentSubjectUseCase: new FindPublicCommentSubjectUseCase(responses),
  reportReviewCommentUseCase: new ReportReviewCommentUseCase(
    responses,
    new HashedReviewReporterKeys(),
    new RateLimitReviewReportLimiter(),
  ),
  listReviewModerationQueueUseCase: new ListReviewModerationQueueUseCase(moderation),
  getReviewModerationSummaryUseCase: new GetReviewModerationSummaryUseCase(moderation),
  getReviewModerationDetailUseCase: new GetReviewModerationDetailUseCase(moderation),
  decideReviewModerationUseCase: new DecideReviewModerationUseCase(moderation, moderationNotifier),
}
