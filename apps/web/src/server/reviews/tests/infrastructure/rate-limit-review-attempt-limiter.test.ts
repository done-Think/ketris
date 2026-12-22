import { describe, expect, it } from 'vitest'

import { InMemoryRateLimitStore } from '@server/security/rate-limit'

import { RateLimitReviewAttemptLimiter } from '../../infrastructure/rate-limit-review-attempt-limiter'

describe('RateLimitReviewAttemptLimiter', () => {
  it('aceita 20 tentativas por hora por pessoa e recusa a 21ª', async () => {
    const limiter = new RateLimitReviewAttemptLimiter(new InMemoryRateLimitStore())

    for (let attempt = 1; attempt <= 20; attempt += 1)
      await expect(limiter.consume('author-1')).resolves.toBe(true)

    await expect(limiter.consume('author-1')).resolves.toBe(false)
    await expect(limiter.consume('author-2')).resolves.toBe(true)
  })
})
