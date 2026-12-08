import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '../prisma'
import { Prisma } from '@prisma/client'
import { PrismaChargeRepository } from '../../financial/infrastructure/prisma-charge.repository'
import { listContracts } from '../../contracts/infrastructure/list-contracts'
import { PrismaContractOpportunityCatalog } from '../../contracts/infrastructure/prisma-contract-opportunity-catalog'
import { PrismaAgendaPropertyCatalog } from '../../agenda/infrastructure/prisma-agenda-property-catalog'
import { contractReadWhere } from '../../contracts/infrastructure/contract-query'
import type { ContractReadScope } from '../../contracts/types/contract-entity'
import type { ChargeReadScope } from '../../financial/types/charge-read-scope'
import { crmListSql } from '../../crm/infrastructure/crm-list-query'

const tenantId = 'review-tenant'
const database = new pg.Client({ connectionString: process.env.DATABASE_URL })

type Plan = { 'Node Type': string; 'Index Name'?: string; Plans?: Plan[] }
type Explanation = { Plan: Plan; 'Execution Time': number }
function indexes(plan: Plan): string[] {
  return [
    ...(plan['Index Name'] ? [plan['Index Name']] : []),
    ...(plan.Plans ?? []).flatMap(indexes),
  ]
}

describe.skipIf(process.env.DATABASE_SEARCH_REVIEW_ISOLATED !== '1')(
  'search indexes in a disposable local database',
  () => {
    beforeAll(async () => {
      const url = new URL(process.env.DATABASE_URL ?? '')
      if (
        process.env.DATABASE_SEARCH_REVIEW_ISOLATED !== '1' ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        !/^\/ketris_db_review_[a-f0-9]{12}$/.test(url.pathname)
      )
        throw new Error(
          'Run through scripts/test-database-search-indexes.mjs with a disposable database.',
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

    it('compares real search plans before and after indexes with 50,000 charges', async () => {
      const directory = path.join(process.cwd(), 'prisma/migrations')
      const definitions: { name: string; sql: string }[] = []
      for (const entry of (await readdir(directory)).sort()) {
        const sql = await readFile(path.join(directory, entry, 'migration.sql'), 'utf8').catch(
          () => '',
        )
        const name = /^CREATE INDEX CONCURRENTLY "([^"]+)"/.exec(sql)?.[1]
        if (name && entry.startsWith('20261203')) definitions.push({ name, sql })
      }
      expect(definitions.length).toBeGreaterThan(20)
      for (const { name } of definitions) await database.query(`DROP INDEX "${name}"`)

      async function capture() {
        const statements: { text: string; values: unknown[] }[] = []
        const query = pg.Client.prototype.query
        const spy = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
          this: pg.Client,
          ...args
        ) {
          const first = (args as unknown[])[0] as string | pg.QueryConfig
          const text = typeof first === 'string' ? first : first.text
          const values =
            typeof first === 'string'
              ? Array.isArray(args[1])
                ? args[1]
                : []
              : (first.values ?? [])
          if (/^\s*SELECT/i.test(text)) statements.push({ text, values })
          return Reflect.apply(query, this, args)
        })
        try {
          const charges = await new PrismaChargeRepository().findMany({
            scope: { kind: 'tenant', tenantId },
            today: new Date('2030-02-01'),
            search: 'needle-9973',
          })
          const contracts = await listContracts(
            { search: 'needle-8973' },
            { kind: 'tenant', tenantId },
          )
          const opportunities = await new PrismaContractOpportunityCatalog().list({
            tenantId,
            page: 1,
            pageSize: 25,
            search: 'needle-9973',
          })
          const agenda = await new PrismaAgendaPropertyCatalog().list({
            actorTenantId: tenantId,
            actorUserId: 'review-user-1',
            actorRole: 'OWNER',
            page: 1,
            pageSize: 25,
            search: 'needle-9973',
          })
          return { statements, results: { charges, contracts, opportunities, agenda } }
        } finally {
          spy.mockRestore()
        }
      }
      async function explain(statements: { text: string; values: unknown[] }[]) {
        const plans: Explanation[] = []
        for (const statement of statements) {
          const result = await database.query(
            `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${statement.text}`,
            statement.values,
          )
          plans.push(result.rows[0]['QUERY PLAN'][0])
        }
        return plans
      }

      const before = await capture()
      const beforePlans = await explain(before.statements)
      for (const { sql } of definitions) await database.query(sql)
      await database.query('ANALYZE')
      const after = await capture()
      const afterPlans = await explain(after.statements)
      expect(after.results).toEqual(before.results)
      expect(after.results.charges.totalCount).toBeGreaterThan(0)
      expect(after.results.contracts.totalCount).toBe(1)
      expect(after.results.opportunities.totalCount).toBe(1)
      expect(after.results.agenda.total).toBe(1)
      const used = [...new Set(afterPlans.flatMap((plan) => indexes(plan.Plan)))]
      expect(used.some((name) => name.endsWith('_trgm_idx'))).toBe(true)
      const totalMs = (plans: Explanation[]) =>
        Math.round(plans.reduce((total, plan) => total + plan['Execution Time'], 0))
      console.log(
        JSON.stringify({
          queries: after.statements.length,
          beforeMs: totalMs(beforePlans),
          afterMs: totalMs(afterPlans),
          usedIndexes: used,
        }),
      )
    }, 120_000)

    it('uses the normalized email index and indexes for tenant ordering', async () => {
      const email = await database.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id FROM users WHERE lower(btrim(email)) = 'review-9973@example.test'`,
      )
      expect(indexes(email.rows[0]['QUERY PLAN'][0].Plan)).toContain('users_normalized_email_idx')
      for (const table of [
        'contracts',
        'charges',
        'opportunities',
        'contacts',
        'leads',
        'properties',
      ]) {
        const plan = await database.query(
          `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT id FROM "${table}" WHERE "tenantId" = $1 ORDER BY "createdAt" DESC, id LIMIT 25`,
          [tenantId],
        )
        expect(indexes(plan.rows[0]['QUERY PLAN'][0].Plan)).toContain(
          `${table}_tenant_created_at_id_idx`,
        )
      }
      const crm = crmListSql('lead', { actorTenantId: tenantId, actorRole: 'OWNER' }, {})
      const query = Prisma.sql`SELECT r.id FROM ${crm.from} WHERE ${crm.filter} ORDER BY ${crm.order} LIMIT 25`
      const crmPlan = await database.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query.text}`,
        query.values,
      )
      expect(indexes(crmPlan.rows[0]['QUERY PLAN'][0].Plan)).toContain(
        'leads_tenant_created_at_id_idx',
      )
    })

    it('counts a broker portfolio through the tenant and responsible indexes', async () => {
      for (const table of ['leads', 'properties']) {
        const plan = await database.query(
          `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT count(*) FROM "${table}" WHERE "tenantId" = $1 AND "responsibleId" = $2`,
          [tenantId, 'review-user-77'],
        )
        expect(indexes(plan.rows[0]['QUERY PLAN'][0].Plan)).toContain(
          `${table}_tenantId_responsibleId_idx`,
        )
      }
    })

    it('preserves tenant, renter, owner and broker scopes in optimized searches and totals', async () => {
      await prisma.tenant.create({
        data: { id: 'review-other', name: 'Other agency', slug: 'review-other' },
      })
      await prisma.user.createMany({
        data: [
          {
            id: 'review-renter',
            tenantId: 'review-other',
            name: 'Renter',
            email: 'renter@example.test',
            passwordHash: 'unused',
            role: 'RENTER',
          },
          {
            id: 'review-owner',
            tenantId: 'review-other',
            name: 'Owner',
            email: 'owner@example.test',
            passwordHash: 'unused',
            role: 'PROPERTY_OWNER',
          },
        ],
      })
      await prisma.contractParty.update({
        where: { id: 'review-party-1' },
        data: { userId: 'review-renter' },
      })
      await prisma.property.update({
        where: { id: 'review-property-2' },
        data: { ownerId: 'review-owner' },
      })
      await prisma.contractParty.create({
        data: {
          id: 'review-landlord',
          tenantId,
          contractId: 'review-contract-3',
          role: 'LANDLORD',
          name: 'Landlord',
          cpf: 'test-only',
          email: 'owner@example.test',
          userId: 'review-owner',
        },
      })
      await prisma.opportunity.update({
        where: { id: 'review-opportunity-4' },
        data: { responsibleId: 'review-user-5' },
      })
      await prisma.charge.create({
        data: {
          tenantId,
          contractId: 'review-contract-1',
          code: 'payable-only',
          description: 'needle',
          type: 'PAYABLE',
          amount: 1,
          dueDate: new Date('2030-02-05'),
        },
      })

      const contractScopes: ContractReadScope[] = [
        { kind: 'tenant', tenantId },
        { kind: 'tenant', tenantId: 'review-other' },
        { kind: 'party', userId: 'review-renter' },
        { kind: 'propertyOwner', tenantId, ownerId: 'review-owner' },
        { kind: 'tenant', tenantId: 'review-other', landlordUserId: 'review-owner' },
        { kind: 'tenant', tenantId, responsibleId: 'review-user-5' },
      ]
      for (const scope of contractScopes) {
        const expected = await prisma.contract.count({ where: contractReadWhere(scope) })
        const actual = await listContracts({ search: 'needle' }, scope)
        expect(actual.totalCount).toBe(expected)
        expect(actual.summary.total).toBe(expected)
      }
      const chargeScopes: [ChargeReadScope, number][] = [
        [{ kind: 'tenant', tenantId: 'review-other' }, 0],
        [{ kind: 'renter', userId: 'review-renter' }, 6],
        [{ kind: 'propertyOwner', tenantId, ownerId: 'review-owner' }, 6],
        [{ kind: 'tenant', tenantId: 'review-other', landlordUserId: 'review-owner' }, 6],
      ]
      for (const [scope, expected] of chargeScopes) {
        const actual = await new PrismaChargeRepository().findMany({
          scope,
          search: 'needle',
          today: new Date('2030-02-01'),
        })
        expect(actual.totalCount).toBe(expected)
        expect(actual.statusCounts.ALL).toBe(expected)
        expect(actual.items).toHaveLength(expected)
      }
      const overdue = await new PrismaChargeRepository().findMany({
        scope: { kind: 'renter', userId: 'review-renter' },
        search: 'needle',
        today: new Date('2030-03-01'),
        status: 'OVERDUE',
      })
      expect(overdue.totalCount).toBe(6)
      expect(overdue.statusCounts.PENDING).toBe(0)
      expect(overdue.statusCounts.OVERDUE).toBe(6)
    }, 60_000)
  },
)
