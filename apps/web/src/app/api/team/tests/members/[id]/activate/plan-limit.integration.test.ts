import { randomUUID } from 'node:crypto'

import type { UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { POST } from '../../../../members/[id]/activate/route'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')

describe('POST /api/team/members/{id}/activate with the plan limit (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function seedAgency(activeAgents: number) {
    const tenant = await prisma.tenant.create({
      data: { name: 'Imobiliária Reativação', slug: `activate-plan-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    const seed = (role: UserRole, active = true) =>
      prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@activate-plan.test`,
          passwordHash: 'hash-fake',
          role,
          active,
        },
      })
    const owner = await seed('OWNER')
    for (let index = 0; index < activeAgents; index++) await seed('AGENT')
    const inactive = await seed('AGENT', false)
    const ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId: owner.tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })

    return { ownerToken, inactiveId: inactive.id }
  }

  function activate(token: string, id: string) {
    return POST(
      new NextRequest(`http://localhost/api/team/members/${id}/activate`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  const isActive = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).active

  beforeAll(() => {
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      {
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        includedUnits: 3,
        extraUnitPrice: 0,
        createdAt: updatedAt,
        updatedAt,
        updatedBy: null,
      },
    ])
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('refuses to reactivate the broker when the agency already uses all the slots', async () => {
    const full = await seedAgency(2)

    const response = await activate(full.ownerToken, full.inactiveId)

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('PLAN_LIMIT_REACHED')
    expect(await isActive(full.inactiveId)).toBe(false)
  })

  it('reactivates the broker when the plan still has room', async () => {
    const agency = await seedAgency(1)

    expect((await activate(agency.ownerToken, agency.inactiveId)).status).toBe(204)
    expect(await isActive(agency.inactiveId)).toBe(true)
  })
})
