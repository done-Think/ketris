import { readFile } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../prisma'
import { spawnSync } from 'node:child_process'
import { uniqueViolation } from '../../shared/prisma-unique-violation'

const tenantId = 'review-tenant'
const database = new pg.Client({ connectionString: process.env.DATABASE_URL })

describe.skipIf(process.env.DATABASE_INTEGRITY_REVIEW_ISOLATED !== '1')(
  'database integrity in a disposable local database',
  () => {
    beforeAll(async () => {
      const url = new URL(process.env.DATABASE_URL ?? '')
      if (
        process.env.DATABASE_INTEGRITY_REVIEW_ISOLATED !== '1' ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        !/^\/ketris_db_review_[a-f0-9]{12}$/.test(url.pathname)
      )
        throw new Error(
          'Run through scripts/test-database-integrity.mjs with a disposable database.',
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
      await database.end()
    })

    it('rejects invalid amounts, dates and due days at the database boundary', async () => {
      for (const assignment of [
        '"dueDay" = 0',
        '"dueDay" = 32',
        'amount = 0',
        'amount = -1',
        '"endDate" = "startDate"',
      ]) {
        await expect(
          database.query(`UPDATE contracts SET ${assignment} WHERE id = 'review-contract-1'`),
        ).rejects.toMatchObject({ code: '23514' })
      }
      await expect(
        database.query(`UPDATE charges SET amount = 0 WHERE id = 'review-charge-1'`),
      ).rejects.toMatchObject({ code: '23514' })
      const constraints = await database.query(
        `SELECT conname, convalidated FROM pg_constraint WHERE conname IN ('contracts_due_day_check','contracts_dates_check','contracts_amount_positive_check','charges_amount_positive_check')`,
      )
      expect(constraints.rows).toHaveLength(4)
      expect(constraints.rows.every((constraint) => constraint.convalidated)).toBe(true)
    })

    it('extracts the real pg adapter unique constraint without serializing metadata', async () => {
      let target: string | null = null
      try {
        await prisma.user.create({
          data: {
            tenantId,
            name: 'Duplicate',
            email: 'review-1@example.test',
            passwordHash: 'unused',
          },
        })
      } catch (error) {
        target = uniqueViolation(error)
      }
      expect(target).toContain('email')
    })

    it('refuses the production seed before any write', async () => {
      const tenantsBefore = await prisma.tenant.count()
      const child = spawnSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 20_000,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          KETRIS_ALLOW_PRODUCTION_SEED: '',
          PLATFORM_ADMIN_EMAIL: 'review-admin@example.test',
        },
      })
      expect(child.status).toBe(1)
      expect(child.stderr).toContain('KETRIS_ALLOW_PRODUCTION_SEED=1')
      expect(await prisma.tenant.count()).toBe(tenantsBefore)
      expect(await prisma.platformAdmin.count()).toBe(0)
    })
  },
)
