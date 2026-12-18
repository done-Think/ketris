import { randomUUID } from 'node:crypto'

import type { PlatformAdminRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { GET as getFinance } from '../../../../finance/route'
import { GET } from '../../../../tenants/[id]/invoices/route'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('GET /api/platform/tenants/[id]/invoices e inadimplência no financeiro (integração)', () => {
  const tokenService = new JosePlatformTokenService()
  const tenantIds: string[] = []
  const adminIds: string[] = []
  const tokens = {} as Record<PlatformAdminRole, string>

  beforeAll(async () => {
    for (const role of ['ADMIN', 'ADMIN_AGENT', 'AGENT'] as const) {
      const admin = await prisma.platformAdmin.create({
        data: {
          name: `Admin ${role}`,
          email: `faturas-${randomUUID()}@ketris.dev`,
          passwordHash: 'hash-fake',
          role,
        },
      })
      adminIds.push(admin.id)
      tokens[role] = await tokenService.sign({
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role,
        active: true,
      })
    }
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.platformAdmin.deleteMany({ where: { id: { in: adminIds } } })
    await prisma.$disconnect()
  })

  async function seedTenant(trialEndsAt: Date | null = null) {
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Conta Faturas',
        slug: `faturas-${randomUUID()}`,
        status: trialEndsAt ? 'TRIAL' : 'ACTIVE',
        trialEndsAt,
      },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  async function seedInvoice(tenantId: string, month: number, dueDate: Date, total: number) {
    return prisma.platformInvoice.create({
      data: {
        tenantId,
        referenceMonth: new Date(Date.UTC(2026, month, 1)),
        dueDate,
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: total,
        extraAmount: 0,
        total,
      },
    })
  }

  function list(tenantId: string, token = tokens.ADMIN) {
    return GET(
      new NextRequest(`http://localhost/api/platform/tenants/${tenantId}/invoices`, {
        headers: { authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id: tenantId }) },
    )
  }

  it('lista só as faturas do tenant, da mais recente para a mais antiga, com o atraso', async () => {
    const tenantId = await seedTenant()
    const other = await seedTenant()
    await seedInvoice(tenantId, 9, new Date(Date.now() - 40 * DAY_IN_MS), 199.99)
    await seedInvoice(tenantId, 10, new Date(Date.now() + 5 * DAY_IN_MS), 219.98)
    await seedInvoice(other, 10, new Date(Date.now() - 40 * DAY_IN_MS), 99.99)

    const response = await list(tenantId, tokens.ADMIN_AGENT)

    expect(response.status).toBe(200)
    const { invoices } = await response.json()
    expect(
      invoices.map((invoice: { total: number; overdue: boolean; tenantId: string }) => [
        invoice.tenantId,
        invoice.total,
        invoice.overdue,
      ]),
    ).toEqual([
      [tenantId, 219.98, false],
      [tenantId, 199.99, true],
    ])
  })

  it('responde 403 para AGENT e 404 para tenant inexistente', async () => {
    const tenantId = await seedTenant()

    expect((await list(tenantId, tokens.AGENT)).status).toBe(403)
    expect((await list(`missing-${randomUUID()}`)).status).toBe(404)
  })

  it('o financeiro soma a inadimplência e mostra os testes vencidos no mês e os que acabam em 3 dias', async () => {
    const late = await seedTenant()
    await seedInvoice(late, 8, new Date(Date.now() - 15 * DAY_IN_MS), 150.5)
    const endingSoon = await seedTenant(new Date(Date.now() + 2 * DAY_IN_MS))
    const endingLater = await seedTenant(new Date(Date.now() + 5 * DAY_IN_MS))
    const expiredRecently = await seedTenant(new Date(Date.now() - 2 * DAY_IN_MS))
    const expiredLongAgo = await seedTenant(new Date(Date.now() - 40 * DAY_IN_MS))

    const response = await getFinance(
      new NextRequest('http://localhost/api/platform/finance', {
        headers: { authorization: `Bearer ${tokens.ADMIN}` },
      }),
    )

    expect(response.status).toBe(200)
    const finance = await response.json()
    expect(finance.delinquency.accounts).toBeGreaterThanOrEqual(1)
    expect(finance.delinquency.amount).toBeGreaterThanOrEqual(150.5)
    const trialIds = finance.trialsEndingSoon.map((trial: { id: string }) => trial.id)
    expect(trialIds).toContain(endingSoon)
    expect(trialIds).toContain(expiredRecently)
    expect(trialIds).not.toContain(endingLater)
    expect(trialIds).not.toContain(expiredLongAgo)
    expect(trialIds.indexOf(expiredRecently)).toBeLessThan(trialIds.indexOf(endingSoon))
    const trialOf = (id: string) =>
      finance.trialsEndingSoon.find((trial: { id: string }) => trial.id === id)
    expect(trialOf(endingSoon)).toMatchObject({
      status: 'TRIAL',
      trialEndsAt: expect.any(String),
      expired: false,
    })
    expect(trialOf(expiredRecently)).toMatchObject({ status: 'TRIAL', expired: true })
  })
})
