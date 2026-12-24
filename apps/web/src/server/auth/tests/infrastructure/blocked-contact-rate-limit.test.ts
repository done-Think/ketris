import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RateLimitReleaseStore } from '@server/security/types/rate-limit.types'

import {
  RateLimitBlockedContactLimiter,
  blockedContactRateLimitKey,
  blockedContactRateLimitPolicy,
} from '../../infrastructure/blocked-contact-rate-limit'

function createStore(): RateLimitReleaseStore {
  return {
    consume: vi.fn().mockResolvedValue({
      allowed: true,
      limit: 1,
      remaining: 0,
      resetAt: 0,
      retryAfter: 86400,
    }),
    peek: vi.fn(),
    release: vi.fn().mockResolvedValue(undefined),
  }
}

describe('RateLimitBlockedContactLimiter', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_TOKEN_SECRET', 'test-secret')
  })

  it('spends and gives back the same hashed key of the user', async () => {
    const store = createStore()
    const limiter = new RateLimitBlockedContactLimiter(store)

    expect(await limiter.consume('user-1')).toEqual({ allowed: true, retryAfter: 86400 })
    await limiter.release('user-1')

    const expected = {
      key: blockedContactRateLimitKey('user-1'),
      policy: blockedContactRateLimitPolicy,
    }
    expect(store.consume).toHaveBeenCalledWith(expected)
    expect(store.release).toHaveBeenCalledWith(expected)
    expect(expected.key).not.toContain('user-1')
  })
})
