import { PostgresRateLimitStore } from '@server/security/postgres-rate-limit-store'
import { createRateLimitPolicy } from '@server/security/rate-limit'
import type { RateLimitStore } from '@server/security/types/rate-limit.types'
import { REVIEW_REPORTS_PER_HOUR } from '@shared/contracts/reviews/review-moderation'

import type { ReviewReportLimiter } from '../application/ports/review-report-guard.port'

const HOUR_MS = 60 * 60 * 1000

export class RateLimitReviewReportLimiter implements ReviewReportLimiter {
  private readonly policy = createRateLimitPolicy(
    'review-reports-hour',
    REVIEW_REPORTS_PER_HOUR,
    HOUR_MS,
  )

  constructor(private readonly store: RateLimitStore = new PostgresRateLimitStore()) {}

  async consume(reporterKey: string): Promise<boolean> {
    const result = await this.store.consume({ key: reporterKey, policy: this.policy })
    return result.allowed
  }
}
