import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { PATCH } from '../../../../users/[id]/approve/route'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')

describe('PATCH /api/auth/users/{id}/approve with the plan limit (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function seedAgency(approvedAgents: number, pendingAgents = 1) {
    const tenant = await prisma.tenant.create({
      data: { name: 'Imobiliária Vínculo', slug: `approve-plan-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    const seed = (role: 'OWNER' | 'AGENT', membershipApprovedAt: Date | null) =>
      prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@approve-plan.test`,
          passwordHash: 'hash-fake',
          role,
          membershipApprovedAt,
        },
      })
    const owner = await seed('OWNER', new Date())
    for (let index = 0; index < approvedAgents; index++) await seed('AGENT', new Date())
    const pendingIds: string[] = []
    for (let index = 0; index < pendingAgents; index++)
      pendingIds.push((await seed('AGENT', null)).id)
    const ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId: owner.tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })

    return { pendingId: pendingIds[0], pendingIds, ownerToken }
  }

  function approve(id: string, token: string) {
    return PATCH(
      new NextRequest(`http://localhost/api/auth/users/${id}/approve`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  const approvedAt = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).membershipApprovedAt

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

  it('approves the request that still fits the plan', async () => {
    const agency = await seedAgency(1)

    expect((await approve(agency.pendingId, agency.ownerToken)).status).toBe(200)
    expect(await approvedAt(agency.pendingId)).not.toBeNull()
  })

  it('refuses to approve the request that would exceed the plan broker limit', async () => {
    const full = await seedAgency(2)

    const response = await approve(full.pendingId, full.ownerToken)

    expect(response.status).toBe(409)
    expect((await response.json()).error).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      message: 'A conta atingiu o limite de corretores do plano.',
    })
    expect(await approvedAt(full.pendingId)).toBeNull()
  })

  it('does not count pending requests in the usage: approves while there is room and refuses the one over the limit', async () => {
    const agency = await seedAgency(1, 2)
    const [first, second] = agency.pendingIds

    expect((await approve(first, agency.ownerToken)).status).toBe(200)
    const response = await approve(second, agency.ownerToken)

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('PLAN_LIMIT_REACHED')
    expect(await approvedAt(first)).not.toBeNull()
    expect(await approvedAt(second)).toBeNull()
  })

  it('does not let a full agency block the approval in another agency', async () => {
    await seedAgency(2)
    const other = await seedAgency(1)

    expect((await approve(other.pendingId, other.ownerToken)).status).toBe(200)
  })
})
