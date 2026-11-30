import { randomUUID } from 'node:crypto'

import pg from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaPropertyRepository } from '../../infrastructure/prisma-property.repository'

const statementDelayMs = 200

function recordStatements() {
  const statements: string[] = []
  const clientQuery = pg.Client.prototype.query
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (this: pg.Client, ...args) {
    const [statement] = args as unknown[]
    statements.push(
      typeof statement === 'string' ? statement : String((statement as { text?: unknown }).text),
    )
    return Reflect.apply(clientQuery, this, args)
  })
  return statements
}

function delayEveryRoundTrip() {
  const wait = () => new Promise((resolve) => setTimeout(resolve, statementDelayMs))
  const poolQuery = pg.Pool.prototype.query
  const clientQuery = pg.Client.prototype.query
  vi.spyOn(pg.Pool.prototype, 'query').mockImplementation(function (this: pg.Pool, ...args) {
    return wait().then(() => Reflect.apply(poolQuery, this, args)) as never
  })
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (this: pg.Client, ...args) {
    if (typeof args.at(-1) === 'function') return Reflect.apply(clientQuery, this, args)
    return wait().then(() => Reflect.apply(clientQuery, this, args)) as never
  })
}

describe('property list queries (database integration)', () => {
  const repository = new PrismaPropertyRepository()
  let tenantId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Property list queries', slug: `list-queries-${randomUUID()}` },
    })
    tenantId = tenant.id
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'List queries broker',
        email: `list-queries-${randomUUID()}@example.test`,
        passwordHash: 'not-used',
        role: 'AGENT',
      },
    })
    for (const [index, status] of (['PUBLISHED', 'PUBLISHED', 'DRAFT'] as const).entries()) {
      await prisma.property.create({
        data: {
          tenantId,
          responsibleId: user.id,
          title: `Listed property ${index}`,
          purpose: 'RENT',
          type: 'APARTMENT',
          status,
          price: 1000 + index,
          address: {
            create: {
              street: 'Test Street',
              number: String(index + 1),
              neighborhood: 'Test',
              city: 'Test City',
              state: 'PR',
              zipCode: '80000-000',
            },
          },
          media: {
            create: [2, 0, 1].map((position) => ({
              url: `https://example.test/${index}-${position}.jpg`,
              position,
            })),
          },
        },
      })
    }
  })

  afterEach(() => vi.restoreAllMocks())
  afterAll(async () => {
    if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  })

  it.each([{}, { sortBy: 'status' as const }])(
    'returns only the cover of each property with the totals of the scope (%j)',
    async (sorting) => {
      const page = await repository.listPage({ tenantId, ...sorting })

      expect(page.properties).toHaveLength(3)
      for (const property of page.properties) {
        expect(property.media).toHaveLength(1)
        expect(property.media[0].url).toMatch(/-0\.jpg$/)
      }
      expect(page.pagination).toMatchObject({ total: 3, totalPages: 1 })
      expect(page.counts).toMatchObject({ PUBLISHED: 2, DRAFT: 1 })
    },
  )

  it('keeps the full gallery in the property detail', async () => {
    const { id } = await prisma.property.findFirstOrThrow({ where: { tenantId } })
    const property = await repository.findByTenantAndId(tenantId, id)
    expect(property?.media).toHaveLength(3)
  })

  it('reads the page outside a transaction', async () => {
    const statements = recordStatements()
    await repository.listPage({ tenantId })

    expect(
      statements.filter((statement) => /^(BEGIN|COMMIT|SET TRANSACTION)/.test(statement)),
    ).toEqual([])
    expect(statements.some((statement) => /GROUP BY/.test(statement))).toBe(true)
  })

  it('waits for at most three round trips in sequence', async () => {
    delayEveryRoundTrip()
    const started = performance.now()
    await repository.listPage({ tenantId })
    const elapsed = performance.now() - started

    // Each round trip costs statementDelayMs; the previous code waited for 15 of them in a row.
    expect(elapsed).toBeLessThan(statementDelayMs * 5)
  })
})
