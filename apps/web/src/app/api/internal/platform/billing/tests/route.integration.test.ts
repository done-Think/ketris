import { randomUUID } from 'node:crypto'

import type { TenantAccountType, TenantStatus } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { suspensionCutoff } from '@server/platform/domain/platform-invoice'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'
import { PrismaPlatformSubscriptionRepository } from '@server/platform/infrastructure/prisma-platform-subscription.repository'
import { PrismaPlatformTenantRepository } from '@server/platform/infrastructure/prisma-platform-tenant.repository'

import { GET } from '../route'

const secret = 'integration-platform-billing-secret-32-bytes'
const updatedAt = new Date('2026-12-01T00:00:00.000Z')
const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('GET /api/internal/platform/billing (integração)', () => {
  const tenantIds: string[] = []
  const startedAt = new Date()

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
        createdAt: new Date(Date.now() - 60 * DAY_IN_MS),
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
    const ownTenants = <T extends { id: string }>(tenants: T[]) =>
      tenants.filter((tenant) => tenantIds.includes(tenant.id))
    const findTenants = PrismaPlatformTenantRepository.prototype.findMany
    vi.spyOn(PrismaPlatformTenantRepository.prototype, 'findMany').mockImplementation(
      async function (this: PrismaPlatformTenantRepository) {
        return ownTenants(await findTenants.call(this))
      },
    )
    const findTrials = PrismaPlatformSubscriptionRepository.prototype.findTrialsEndingBy
    vi.spyOn(
      PrismaPlatformSubscriptionRepository.prototype,
      'findTrialsEndingBy',
    ).mockImplementation(async function (this: PrismaPlatformSubscriptionRepository, limit: Date) {
      return ownTenants(await findTrials.call(this, limit))
    })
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
      {
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        includedUnits: 5,
        extraUnitPrice: 19.99,
        createdAt: updatedAt,
        updatedAt,
        updatedBy: null,
      },
    ])
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await prisma.platformInvoice.deleteMany({ where: { createdAt: { gte: startedAt } } })
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('recusa sem o segredo e não mexe em nada', async () => {
    const expired = await seedTenant('TRIAL', new Date(Date.now() - DAY_IN_MS))

    expect((await run('Bearer errado')).status).toBe(401)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: expired } })).status).toBe('TRIAL')
  })

  it('encerra o teste vencido sem faturar o mês em que a conta virou ativa e não repete na segunda rodada', async () => {
    const expired = await seedTenant('TRIAL', new Date(Date.now() - DAY_IN_MS))
    const running = await seedTenant('TRIAL', new Date(Date.now() + 5 * DAY_IN_MS))
    const manualTrial = await seedTenant('TRIAL')
    const active = await seedTenant('ACTIVE')
    const suspended = await seedTenant('SUSPENDED')

    const response = await run()

    expect(response.status).toBe(200)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: expired } })).status).toBe(
      'ACTIVE',
    )
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId: expired },
        select: { fromStatus: true, toStatus: true, changedById: true },
      }),
    ).toEqual([{ fromStatus: 'TRIAL', toStatus: 'ACTIVE', changedById: null }])
    expect(await invoicesOf(expired)).toHaveLength(0)
    const [first] = await invoicesOf(active)
    expect(first).toMatchObject({ status: 'OPEN', accountType: 'INDIVIDUAL', usage: 0 })
    expect(first.total.toNumber()).toBe(49.99)
    expect(first.dueDate.getUTCDate()).toBe(10)
    expect(await invoicesOf(active)).toHaveLength(1)
    for (const untouched of [running, manualTrial, suspended])
      expect(await invoicesOf(untouched)).toHaveLength(0)
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: running } })).status).toBe('TRIAL')

    await run()

    expect(await invoicesOf(expired)).toHaveLength(0)
    expect(await invoicesOf(active)).toHaveLength(1)
  })

  it('não cobra na fatura da imobiliária o corretor com vínculo pendente', async () => {
    const agency = await seedTenant('ACTIVE', null, 'AGENCY')
    await prisma.user.createMany({
      data: [
        { role: 'OWNER' as const, membershipApprovedAt: new Date() },
        { role: 'AGENT' as const, membershipApprovedAt: new Date() },
        { role: 'AGENT' as const, membershipApprovedAt: null },
      ].map(({ role, membershipApprovedAt }) => ({
        tenantId: agency,
        name: `Pessoa ${role}`,
        email: `${role.toLowerCase()}-${randomUUID()}@billing.test`,
        passwordHash: 'hash-fake',
        role,
        membershipApprovedAt,
      })),
    })

    expect((await run()).status).toBe(200)

    const [invoice] = await invoicesOf(agency)
    expect(invoice).toMatchObject({ accountType: 'AGENCY', usage: 2, extraUnits: 0 })
    expect(invoice.total.toNumber()).toBe(199.99)
  })

  it('suspende por falta de pagamento só com a suspensão automática ligada', async () => {
    const late = await seedTenant('ACTIVE')
    const onTime = await seedTenant('ACTIVE')
    const atCutoff = await seedTenant('ACTIVE')
    const dayBeforeCutoff = await seedTenant('ACTIVE')
    const longAgo = new Date(Date.now() - 40 * DAY_IN_MS)
    const recent = new Date(Date.now() - 3 * DAY_IN_MS)
    const cutoff = suspensionCutoff(new Date())
    await prisma.platformInvoice.createMany({
      data: [
        { tenantId: late, dueDate: longAgo },
        { tenantId: onTime, dueDate: recent },
        { tenantId: atCutoff, dueDate: cutoff },
        { tenantId: dayBeforeCutoff, dueDate: new Date(cutoff.getTime() - DAY_IN_MS) },
      ].map(({ tenantId, dueDate }) => ({
        tenantId,
        referenceMonth: new Date(Date.UTC(2020, 0, 1)),
        dueDate,
        accountType: 'INDIVIDUAL' as const,
        usage: 1,
        includedUnits: 5,
        extraUnits: 0,
        basePrice: 49.99,
        extraAmount: 0,
        total: 49.99,
      })),
    })
    const statusOf = async (id: string) =>
      (await prisma.tenant.findUniqueOrThrow({ where: { id } })).status

    await run()
    expect(await statusOf(late)).toBe('ACTIVE')

    vi.stubEnv('PLATFORM_AUTO_SUSPENSION_ENABLED', 'true')
    try {
      expect((await run()).status).toBe(200)
    } finally {
      vi.stubEnv('PLATFORM_AUTO_SUSPENSION_ENABLED', 'false')
    }

    expect(await statusOf(late)).toBe('SUSPENDED')
    expect(await statusOf(dayBeforeCutoff)).toBe('SUSPENDED')
    expect(await statusOf(atCutoff)).toBe('ACTIVE')
    expect(await statusOf(onTime)).toBe('ACTIVE')
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId: late },
        select: { fromStatus: true, toStatus: true, changedById: true, reason: true },
      }),
    ).toEqual([
      { fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', changedById: null, reason: 'NONPAYMENT' },
    ])
  })
})
