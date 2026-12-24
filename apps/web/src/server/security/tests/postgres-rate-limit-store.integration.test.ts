import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { PostgresRateLimitStore } from '../postgres-rate-limit-store'
import { createRateLimitPolicy } from '../rate-limit'

describe('Postgres shared rate limit', () => {
  it('peeks the count and the seconds left from the database clock without spending', async () => {
    const key = `peek-${randomUUID()}`
    const policy = createRateLimitPolicy('auth-code-attempts-hour', 10, 60 * 60_000)
    const store = new PostgresRateLimitStore()
    try {
      expect(await store.peek({ key, policy })).toEqual({ count: 0, retryAfter: 0 })
      await store.consume({ key, policy })
      await store.consume({ key, policy })
      await prisma.$executeRaw`UPDATE "auth_rate_limit_buckets" SET "resetAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '90 seconds' WHERE "key" = ${`${policy.name}:${key}`}`

      const first = await store.peek({ key, policy })
      const second = await store.peek({ key, policy })

      expect(first.count).toBe(2)
      expect(second.count).toBe(2)
      expect(first.retryAfter).toBeGreaterThanOrEqual(89)
      expect(first.retryAfter).toBeLessThanOrEqual(90)
    } finally {
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" = ${`${policy.name}:${key}`}`
    }
  })

  it('gives one unit back to an active counter and never goes below zero', async () => {
    const key = `release-${randomUUID()}`
    const policy = createRateLimitPolicy('blocked-account-contact', 1, 24 * 60 * 60_000)
    const store = new PostgresRateLimitStore()
    try {
      await store.release({ key, policy })
      expect(await store.peek({ key, policy })).toEqual({ count: 0, retryAfter: 0 })

      expect((await store.consume({ key, policy })).allowed).toBe(true)
      expect((await store.consume({ key, policy })).allowed).toBe(false)
      await store.release({ key, policy })
      await store.release({ key, policy })
      await store.release({ key, policy })

      expect((await store.peek({ key, policy })).count).toBe(0)
      expect((await store.consume({ key, policy })).allowed).toBe(true)
    } finally {
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" = ${`${policy.name}:${key}`}`
    }
  })

  it('frees the slot after a refused attempt pushed the counter past the limit', async () => {
    const key = `release-refused-${randomUUID()}`
    const policy = createRateLimitPolicy('blocked-account-contact', 1, 24 * 60 * 60_000)
    const store = new PostgresRateLimitStore()
    try {
      expect((await store.consume({ key, policy })).allowed).toBe(true)
      expect((await store.consume({ key, policy })).allowed).toBe(false)
      await store.release({ key, policy })

      expect((await store.consume({ key, policy })).allowed).toBe(true)
    } finally {
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" = ${`${policy.name}:${key}`}`
    }
  })

  it('cleans 500 expired counters while preserving active counters', async () => {
    const prefix = `cleanup-${randomUUID()}:`
    const activeKey = `${prefix}active`
    try {
      await prisma.$executeRaw`
        INSERT INTO "auth_rate_limit_buckets" ("key", "count", "resetAt", "createdAt", "updatedAt")
        SELECT ${prefix} || i::text, 1, (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '1 day',
          CURRENT_TIMESTAMP AT TIME ZONE 'UTC', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
        FROM generate_series(1, 500) i
      `
      await new PostgresRateLimitStore().consume({
        key: activeKey,
        policy: createRateLimitPolicy('api', 10, 60_000),
      })
      await new PostgresRateLimitStore().cleanupExpired()
      const [remaining] = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) FROM "auth_rate_limit_buckets" WHERE "key" LIKE ${`${prefix}%`}
      `
      expect(Number(remaining.count)).toBe(0)
      const [active] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT "count" FROM "auth_rate_limit_buckets" WHERE "key" = ${`api:${activeKey}`}
      `
      expect(active.count).toBe(1)
    } finally {
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" LIKE ${`${prefix}%`} OR "key" = ${`api:${activeKey}`}`
    }
  })

  it.each(['auth', 'auth-password-recovery', 'api', 'marketplace-inquiry'])(
    'shares an atomic capped %s counter across instances and resets expired windows',
    async (policyName) => {
      const key = `test-${randomUUID()}`
      const storedKey = `${policyName}:${key}`
      const stores = [
        new PostgresRateLimitStore(),
        new PostgresRateLimitStore(),
        new PostgresRateLimitStore(),
      ]
      const policy = createRateLimitPolicy(policyName, 10, 15 * 60_000)

      try {
        const results = await Promise.all(
          Array.from({ length: 30 }, (_, index) =>
            stores[index % stores.length].consume({ key, policy }),
          ),
        )
        expect(results.filter((result) => result.allowed)).toHaveLength(10)
        expect(results.filter((result) => !result.allowed)).toHaveLength(20)
        const [bucket] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT "count" FROM "auth_rate_limit_buckets" WHERE "key" = ${storedKey}
      `
        expect(bucket.count).toBe(11)
        await prisma.$executeRaw`
        UPDATE "auth_rate_limit_buckets" SET "resetAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '1 second'
        WHERE "key" = ${storedKey}
      `
        const nextWindow = await stores[1].consume({ key, policy })
        expect(nextWindow.allowed).toBe(true)
        expect(nextWindow.remaining).toBe(9)
        expect(nextWindow.retryAfter).toBe(900)
      } finally {
        await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" = ${storedKey}`
      }
    },
  )

  it('reserves batches atomically across instances without granting more than the limit', async () => {
    const key = `batch-${randomUUID()}`
    const storedKey = `api:${key}`
    const stores = [new PostgresRateLimitStore(), new PostgresRateLimitStore()]
    const policy = createRateLimitPolicy('api', 25, 60_000)

    try {
      const reservations = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          stores[index % stores.length].reserve({ key, policy, tokens: 10 }),
        ),
      )
      expect(reservations.reduce((total, item) => total + item.granted, 0)).toBe(25)
      expect(reservations.filter((item) => item.granted === 0)).toHaveLength(3)
      expect(Math.min(...reservations.map((item) => item.remaining))).toBe(0)
      expect(await stores[0].consume({ key, policy })).toMatchObject({
        allowed: false,
        remaining: 0,
      })
      const [bucket] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT "count" FROM "auth_rate_limit_buckets" WHERE "key" = ${storedKey}
      `
      expect(bucket.count).toBeLessThanOrEqual(policy.limit + 10)

      await prisma.$executeRaw`
        UPDATE "auth_rate_limit_buckets" SET "resetAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '1 second'
        WHERE "key" = ${storedKey}
      `
      const nextWindow = await stores[1].reserve({ key, policy, tokens: 10 })
      expect(nextWindow).toMatchObject({ granted: 10, remaining: 15 })
      expect(nextWindow.resetAt - nextWindow.observedAt).toBe(60_000)
    } finally {
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" = ${storedKey}`
    }
  })
})
