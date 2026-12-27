import { describe, expect, it } from 'vitest'

import { InMemoryRateLimitStore } from '@server/security/rate-limit'
import { REVIEW_REPORTS_PER_HOUR } from '@shared/contracts/reviews/review-moderation'

import { HashedReviewReporterKeys } from '../../infrastructure/hashed-review-reporter-keys'
import { RateLimitReviewReportLimiter } from '../../infrastructure/rate-limit-review-report-limiter'

describe('HashedReviewReporterKeys', () => {
  it('turns the address into a stable key that never contains the address', () => {
    const keys = new HashedReviewReporterKeys(() => 'secret-a')

    const key = keys.keyOf('203.0.113.7')

    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(key).not.toContain('203.0.113.7')
    expect(keys.keyOf('203.0.113.7')).toBe(key)
    expect(keys.keyOf('203.0.113.8')).not.toBe(key)
    expect(new HashedReviewReporterKeys(() => 'secret-b').keyOf('203.0.113.7')).not.toBe(key)
  })

  it('refuses to work without the secret', () => {
    expect(() => new HashedReviewReporterKeys(() => undefined).keyOf('203.0.113.7')).toThrow()
  })
})

describe('RateLimitReviewReportLimiter', () => {
  it('accepts 5 reports per hour per address and refuses the 6th', async () => {
    const limiter = new RateLimitReviewReportLimiter(new InMemoryRateLimitStore())

    for (let report = 1; report <= REVIEW_REPORTS_PER_HOUR; report += 1)
      await expect(limiter.consume('reporter-1')).resolves.toBe(true)

    expect(REVIEW_REPORTS_PER_HOUR).toBe(5)
    await expect(limiter.consume('reporter-1')).resolves.toBe(false)
    await expect(limiter.consume('reporter-2')).resolves.toBe(true)
  })
})
