import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import pg from 'pg'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '../prisma'
import { databasePoolOptions } from '../connection-options'
import { rateLimitPrisma } from '../rate-limit-prisma'

vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: vi.fn(),
}))
vi.mock('next-intl/middleware', () => ({ default: () => () => new Response(null) }))

const database = new pg.Client({ connectionString: process.env.DATABASE_URL })

describe.skipIf(process.env.DATABASE_REVIEW_ISOLATED !== '1')(
  'database review in a disposable local database',
  () => {
    beforeAll(async () => {
      const url = new URL(process.env.DATABASE_URL ?? '')
      if (
        process.env.DATABASE_REVIEW_ISOLATED !== '1' ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        !/^\/ketris_db_review_[a-f0-9]{12}$/.test(url.pathname)
      )
        throw new Error(
          'Run through scripts/test-database-resilience.mjs with a disposable database.',
        )
      await database.connect()
      await database.query(
        await readFile(
          path.join(process.cwd(), 'src/server/db/tests/fixtures/database-review.sql'),
          'utf8',
        ),
      )
    }, 120_000)

    afterAll(async () => {
      await prisma.$disconnect()
      await rateLimitPrisma.$disconnect()
      await database.end()
    })

    it('serves a 100-request HTTP burst without exceeding the configured database pool', async () => {
      const { proxy } = await import('../../../proxy')
      const { GET } = await import('../../../app/api/marketplace/stats/route')
      const server = createServer(async (incoming, outgoing) => {
        try {
          const request = new NextRequest(`http://localhost${incoming.url}`, {
            headers: { 'X-Ketris-Api-Version': '3' },
          })
          const limited = await proxy(request)
          const response = limited.headers.get('x-middleware-next') ? await GET() : limited
          outgoing.writeHead(response.status, Object.fromEntries(response.headers))
          outgoing.end(await response.text())
        } catch {
          outgoing.writeHead(500)
          outgoing.end()
        }
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('HTTP listener missing')
      let peak = 0
      const observations: Promise<void>[] = []
      let monitorError: unknown
      let observing = false
      const monitor = setInterval(() => {
        if (observing) return
        observing = true
        observations.push(
          database
            .query(
              `SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND application_name = 'ketris-web'`,
            )
            .then((result) => {
              peak = Math.max(peak, result.rows[0].count)
            })
            .catch((error) => {
              monitorError = error
            })
            .finally(() => {
              observing = false
            }),
        )
      }, 10)
      try {
        const statuses = await Promise.all(
          Array.from({ length: 100 }, async () => {
            const response = await fetch(`http://127.0.0.1:${address.port}/api/marketplace/stats`)
            await response.text()
            return response.status
          }),
        )
        expect(statuses).toEqual(Array.from({ length: 100 }, () => 200))
        expect(peak).toBeGreaterThan(0)
        expect(peak).toBeLessThanOrEqual(databasePoolOptions.max)
        console.log(
          JSON.stringify({
            concurrentRequests: 100,
            success: statuses.filter((status) => status === 200).length,
            limited: statuses.filter((status) => status === 429).length,
            peakConnections: peak,
          }),
        )
      } finally {
        clearInterval(monitor)
        await Promise.all(observations)
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        )
        if (monitorError) throw monitorError
      }
    }, 60_000)

    it('keeps real API reads available while the PostgreSQL counter is locked', async () => {
      vi.resetModules()
      const { proxy } = await import('../../../proxy')
      const { GET } = await import('../../../app/api/marketplace/stats/route')
      await database.query('BEGIN')
      try {
        await database.query('LOCK TABLE auth_rate_limit_buckets IN ACCESS EXCLUSIVE MODE')
        const start = performance.now()
        const response = await proxy(
          new NextRequest('http://localhost/api/marketplace/stats', {
            headers: { 'X-Ketris-Api-Version': '3' },
          }),
        )
        expect(response.status).toBe(200)
        expect(response.headers.get('X-RateLimit-Mode')).toBe('local-fallback')
        expect(performance.now() - start).toBeLessThan(1_000)
        expect((await GET()).status).toBe(200)
        for (const pathname of ['/api/auth/login', '/api/marketplace/properties/p/inquiries']) {
          const blocked = await proxy(
            new NextRequest(`http://localhost${pathname}`, { method: 'POST' }),
          )
          expect(blocked.status).toBe(503)
        }
      } finally {
        await database.query('ROLLBACK')
      }
    })
  },
)
