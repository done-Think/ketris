import { randomUUID } from 'node:crypto'

import type { UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { POST as inviteBroker } from '../../invitations/route'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')

describe('POST /api/team/invitations with the plan limit (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []
  let extraUnitPrice = 0

  async function seedAgency(agents: number, pendingAgents = 0) {
    const tenant = await prisma.tenant.create({
      data: { name: 'Imobiliária Limite', slug: `team-plan-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    const seed = async (role: UserRole, membershipApprovedAt: Date | null = new Date()) =>
      prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@team-plan.test`,
          passwordHash: 'hash-fake',
          role,
          membershipApprovedAt,
        },
      })
    const owner = await seed('OWNER')
    for (let index = 0; index < agents; index++) await seed('AGENT')
    for (let index = 0; index < pendingAgents; index++) await seed('AGENT', null)
    const ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId: owner.tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })

    return { tenantId: tenant.id, ownerToken }
  }

  function invite(token: string) {
    return inviteBroker(
      new NextRequest('http://localhost/api/team/invitations', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Bruna',
          email: `bruna-${randomUUID()}@team-plan.test`,
          locale: 'pt-BR',
        }),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
      }),
    )
  }

  const countBrokers = (tenantId: string) =>
    prisma.user.count({ where: { tenantId, role: { in: ['OWNER', 'AGENT'] }, active: true } })

  beforeAll(() => {
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockImplementation(async () => [
      {
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        includedUnits: 3,
        extraUnitPrice,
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

  it('refuses the invitation when the agency already uses all the brokers of the plan', async () => {
    extraUnitPrice = 0
    const full = await seedAgency(2)

    const response = await invite(full.ownerToken)

    expect(response.status).toBe(409)
    expect((await response.json()).error).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      message: 'A conta atingiu o limite de corretores do plano.',
    })
    expect(await countBrokers(full.tenantId)).toBe(3)
  })

  it('invites in the other agency while it has room and stops when it is full', async () => {
    extraUnitPrice = 0
    await seedAgency(2)
    const other = await seedAgency(1)

    expect((await invite(other.ownerToken)).status).toBe(201)
    expect((await invite(other.ownerToken)).status).toBe(409)
    expect(await countBrokers(other.tenantId)).toBe(3)
  })

  it('does not let pending membership requests take the invitation slot', async () => {
    extraUnitPrice = 0
    const agency = await seedAgency(1, 2)

    expect((await invite(agency.ownerToken)).status).toBe(201)
    expect((await invite(agency.ownerToken)).status).toBe(409)
  })

  it('invites beyond the included brokers when the plan charges for the extra broker', async () => {
    extraUnitPrice = 19.99
    const full = await seedAgency(2)

    expect((await invite(full.ownerToken)).status).toBe(201)
  })
})
