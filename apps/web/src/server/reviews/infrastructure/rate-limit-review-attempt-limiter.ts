import { PostgresRateLimitStore } from '@server/security/postgres-rate-limit-store'
import { createRateLimitPolicy } from '@server/security/rate-limit'
import type { RateLimitStore } from '@server/security/types/rate-limit.types'

import type { ReviewAttemptLimiter } from '../application/ports/review-attempt-limiter.port'
import { REVIEW_ATTEMPTS_PER_HOUR } from '../domain/review-policy'

const HOUR_MS = 60 * 60 * 1000

export class RateLimitReviewAttemptLimiter implements ReviewAttemptLimiter {
  private readonly policy = createRateLimitPolicy(
    'review-attempts-hour',
    REVIEW_ATTEMPTS_PER_HOUR,
    HOUR_MS,
  )

  constructor(private readonly store: RateLimitStore = new PostgresRateLimitStore()) {}

  async consume(authorUserId: string): Promise<boolean> {
    const result = await this.store.consume({ key: authorUserId, policy: this.policy })
    return result.allowed
  }
}
