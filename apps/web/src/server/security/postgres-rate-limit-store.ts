import { rateLimitPrisma } from '@server/db/rate-limit-prisma'

import type {
  RateLimitDatabase,
  RateLimitInput,
  RateLimitPeek,
  RateLimitReleaseStore,
  RateLimitReservation,
  RateLimitReservationInput,
  RateLimitResult,
  StoredRateLimitBucket,
} from './types/rate-limit.types'

export class PostgresRateLimitStore implements RateLimitReleaseStore {
  private nextCleanupAt = 0

  constructor(private readonly database: RateLimitDatabase = rateLimitPrisma) {}

  async consume(input: RateLimitInput): Promise<RateLimitResult> {
    const { limit } = input.policy
    const bucket = await this.increment(input, 1)

    return {
      allowed: bucket.count <= limit,
      limit,
      remaining: Math.max(limit - bucket.count, 0),
      resetAt: bucket.resetAt.getTime(),
      retryAfter: Math.max(
        Math.ceil((bucket.resetAt.getTime() - bucket.observedAt.getTime()) / 1000),
        1,
      ),
    }
  }

  async reserve(input: RateLimitReservationInput): Promise<RateLimitReservation> {
    const { limit } = input.policy
    const tokens = Math.max(Math.min(Math.floor(input.tokens), limit), 1)
    const bucket = await this.increment(input, tokens)
    const previous = Math.min(bucket.count - tokens, limit)
    const granted = Math.max(Math.min(tokens, limit - previous), 0)

    return {
      granted,
      remaining: Math.max(limit - previous - granted, 0),
      resetAt: bucket.resetAt.getTime(),
      observedAt: bucket.observedAt.getTime(),
    }
  }

  private async increment(input: RateLimitInput, tokens: number): Promise<StoredRateLimitBucket> {
    const key = `${input.policy.name}:${input.key}`
    const { limit, windowMs } = input.policy
    const [bucket] = await this.database.$queryRaw<StoredRateLimitBucket[]>`
      INSERT INTO "auth_rate_limit_buckets" ("key", "count", "resetAt", "createdAt", "updatedAt")
      VALUES (
        ${key}, ${tokens}::integer,
        date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + ${windowMs}::double precision * INTERVAL '1 millisecond',
        date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'), date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
      )
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "auth_rate_limit_buckets"."resetAt" <= date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') THEN ${tokens}::integer
          ELSE LEAST("auth_rate_limit_buckets"."count" + ${tokens}::integer, ${limit}::integer + ${tokens}::integer)
        END,
        "resetAt" = CASE
          WHEN "auth_rate_limit_buckets"."resetAt" <= date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
            THEN date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + ${windowMs}::double precision * INTERVAL '1 millisecond'
          ELSE "auth_rate_limit_buckets"."resetAt"
        END,
        "updatedAt" = date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
      RETURNING "count", "resetAt", date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS "observedAt"
    `

    if (!bucket) throw new Error('Contador de requisições indisponível.')

    return bucket
  }

  async peek(input: Omit<RateLimitInput, 'now'>): Promise<RateLimitPeek> {
    const key = `${input.policy.name}:${input.key}`
    const [bucket] = await this.database.$queryRaw<StoredRateLimitBucket[]>`
      SELECT "count", "resetAt", date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS "observedAt"
      FROM "auth_rate_limit_buckets"
      WHERE "key" = ${key}
        AND "resetAt" > date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
    `
    if (!bucket) return { count: 0, retryAfter: 0 }
    return {
      count: bucket.count,
      retryAfter: Math.max(
        Math.ceil((bucket.resetAt.getTime() - bucket.observedAt.getTime()) / 1000),
        1,
      ),
    }
  }

  async release(input: Omit<RateLimitInput, 'now'>): Promise<void> {
    const key = `${input.policy.name}:${input.key}`
    await this.database.$executeRaw`
      UPDATE "auth_rate_limit_buckets"
      SET "count" = GREATEST(LEAST("count", ${input.policy.limit}::integer) - 1, 0),
        "updatedAt" = date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
      WHERE "key" = ${key}
        AND "resetAt" > date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
    `
  }

  async cleanupExpired(): Promise<number> {
    if (Date.now() < this.nextCleanupAt) return 0
    this.nextCleanupAt = Date.now() + 60_000
    const deadline = Date.now() + 1_000
    let removed = 0
    try {
      for (let batch = 0; batch < 10; batch += 1) {
        const count = await this.database.$executeRaw`
          DELETE FROM "auth_rate_limit_buckets"
          WHERE "key" IN (
            SELECT "key" FROM "auth_rate_limit_buckets"
            WHERE "resetAt" <= date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
            ORDER BY "resetAt", "key" LIMIT 100 FOR UPDATE SKIP LOCKED
          ) AND "resetAt" <= date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
        `
        removed += count
        if (count < 100) return removed
        if (Date.now() >= deadline) break
      }
      this.nextCleanupAt = Date.now() + 1_000
    } catch {
      this.nextCleanupAt = Date.now() + 5_000
      console.error('[rate-limit] Counter cleanup failed; retry scheduled.')
    }
    return removed
  }
}
