import { randomUUID } from 'node:crypto'

import type { TenantAccountType, TenantStatus } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { GET } from '../route'

const secret = 'integration-platform-billing-secret-32-bytes'
const updatedAt = new Date('2026-12-01T00:00:00.000Z')
const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('GET /api/internal/platform/billing (integração)', () => {
  const tenantIds: string[] = []

  async function seedTenant(
    status: TenantStatus,
    trialEndsAt: Date | null = null,
    accountType: TenantAccountType = 'INDIVIDUAL',
  ) {
    const tenant = await prisma.tenant.create({
      data: {
        name: `Conta ${status}`,
        slug: `billing-${randomUUID()}`,
        accountType,
        status,
        trialEndsAt,
      },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  function run(authorization = `Bearer ${secret}`) {
    return GET(
      new NextRequest('http://localhost/api/internal/platform/billing', {
        headers: { authorization },
      }),
    )
  }

  const invoicesOf = (tenantId: string) => prisma.platformInvoice.findMany({ where: { tenantId } })

  beforeAll(() => {
    vi.stubEnv('PLATFORM_BILLING_SECRET', secret)
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      {
        accountType: 'INDIVIDUAL',
        monthlyPrice: 49.99,
        includedUnits: 5,
        extraUnitPrice: 0,
        createdAt: updatedAt,
        updatedAt,
        updatedBy: null,
      },
    ])
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('recusa sem o segredo e não mexe em nada', async () => {
    const expired = await seedTenant('TRIAL', new Date(Date.now() - DAY_IN_MS))

    expect((await run('Bearer errado')).status).toBe(401)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: expired } })).status).toBe('TRIAL')
  })

  it('encerra o teste vencido com a primeira fatura e não repete na segunda rodada', async () => {
    const expired = await seedTenant('TRIAL', new Date(Date.now() - DAY_IN_MS))
    const running = await seedTenant('TRIAL', new Date(Date.now() + 5 * DAY_IN_MS))
    const manualTrial = await seedTenant('TRIAL')
    const active = await seedTenant('ACTIVE')
    const suspended = await seedTenant('SUSPENDED')

    const response = await run()

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.trialsEnded).toBeGreaterThanOrEqual(1)
    expect(body.invoicesCreated).toBeGreaterThanOrEqual(2)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: expired } })).status).toBe(
      'ACTIVE',
    )
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId: expired },
        select: { fromStatus: true, toStatus: true, changedById: true },
      }),
    ).toEqual([{ fromStatus: 'TRIAL', toStatus: 'ACTIVE', changedById: null }])
    const [first] = await invoicesOf(expired)
    expect(first).toMatchObject({ status: 'OPEN', accountType: 'INDIVIDUAL', usage: 0 })
    expect(first.total.toNumber()).toBe(49.99)
    expect(first.dueDate.getUTCDate()).toBe(10)
    expect(await invoicesOf(active)).toHaveLength(1)
    for (const untouched of [running, manualTrial, suspended])
      expect(await invoicesOf(untouched)).toHaveLength(0)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: running } })).status).toBe('TRIAL')

    await run()

    expect(await invoicesOf(expired)).toHaveLength(1)
    expect(await invoicesOf(active)).toHaveLength(1)
  })
})
