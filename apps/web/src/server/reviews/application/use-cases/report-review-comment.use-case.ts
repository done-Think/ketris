import { ReviewNotFoundError, ReviewReportRateLimitedError } from '../../domain/errors'
import type { ReviewReportInput } from '../../types/review-moderation'
import type { PublicReviewCommentRepository } from '../ports/public-review-comment-repository.port'
import type { ReviewReportLimiter, ReviewReporterKeys } from '../ports/review-report-guard.port'

export class ReportReviewCommentUseCase {
  constructor(
    private readonly repository: PublicReviewCommentRepository,
    private readonly keys: ReviewReporterKeys,
    private readonly limiter: ReviewReportLimiter,
  ) {}

  async execute(input: ReviewReportInput): Promise<void> {
    const target = await this.repository.findReportTarget(input.reviewId)
    if (!target) throw new ReviewNotFoundError()

    const reporterKey = this.keys.keyOf(input.clientAddress)
    if (await this.repository.hasReport(target.reviewId, reporterKey)) return
    if (!(await this.limiter.consume(reporterKey))) throw new ReviewReportRateLimitedError()

    await this.repository.createReport({
      tenantId: target.tenantId,
      reviewId: target.reviewId,
      reporterKey,
      reason: input.reason,
      details: input.details?.trim() || null,
    })
  }
}
