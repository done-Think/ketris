import { createHmac } from 'node:crypto'

import { PostgresRateLimitStore } from '@server/security/postgres-rate-limit-store'
import { createRateLimitPolicy } from '@server/security/rate-limit'
import type { RateLimitReleaseStore } from '@server/security/types/rate-limit.types'

import { BlockedContactLimitUnavailableError } from '../domain/errors'
import type {
  BlockedContactLimit,
  BlockedContactLimiter,
} from '../application/ports/blocked-contact-limiter.port'

const BLOCKED_CONTACT_WINDOW_MS = 24 * 60 * 60_000

export const blockedContactRateLimitPolicy = createRateLimitPolicy(
  'blocked-account-contact',
  1,
  BLOCKED_CONTACT_WINDOW_MS,
)

export function blockedContactRateLimitKey(userId: string): string {
  const secret = process.env.AUTH_TOKEN_SECRET
  if (!secret) throw new BlockedContactLimitUnavailableError()
  return createHmac('sha256', secret)
    .update(JSON.stringify(['blocked-account-contact:v1', userId]))
    .digest('hex')
}

export class RateLimitBlockedContactLimiter implements BlockedContactLimiter {
  constructor(private readonly store: RateLimitReleaseStore = new PostgresRateLimitStore()) {}

  async consume(userId: string): Promise<BlockedContactLimit> {
    const key = blockedContactRateLimitKey(userId)
    try {
      const result = await this.store.consume({ key, policy: blockedContactRateLimitPolicy })
      return { allowed: result.allowed, retryAfter: result.retryAfter }
    } catch (error) {
      throw new BlockedContactLimitUnavailableError(error)
    }
  }

  async release(userId: string): Promise<void> {
    await this.store.release({
      key: blockedContactRateLimitKey(userId),
      policy: blockedContactRateLimitPolicy,
    })
  }
}
