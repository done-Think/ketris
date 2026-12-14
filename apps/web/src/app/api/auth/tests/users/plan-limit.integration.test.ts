import { randomUUID } from 'node:crypto'

import type { UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { PATCH } from '../../users/[id]/route'
import { POST } from '../../users/route'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')

describe('/api/auth/users com o limite de corretores do plano (integração)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function seedFullAgency() {
    const tenant = await prisma.tenant.create({
      data: { name: 'Imobiliária Cheia', slug: `users-plan-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    const seed = (role: UserRole) =>
      prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@users-plan.test`,
          passwordHash: 'hash-fake',
          role,
        },
      })
    const owner = await seed('OWNER')
    await seed('AGENT')
    const propertyOwner = await seed('PROPERTY_OWNER')
    const ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId: owner.tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })

    return { tenantId: tenant.id, ownerToken, propertyOwnerId: propertyOwner.id }
  }

  function createUser(token: string, role: UserRole) {
    return POST(
      new NextRequest('http://localhost/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Nova Pessoa',
          email: `nova-${randomUUID()}@users-plan.test`,
          password: 'senha-longa-123',
          role,
        }),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
      }),
    )
  }

  const countBrokers = (tenantId: string) =>
    prisma.user.count({ where: { tenantId, role: { in: ['OWNER', 'AGENT'] }, active: true } })

  beforeAll(() => {
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      {
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        includedUnits: 2,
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

  it('recusa criar corretor com a imobiliária cheia, mas cria o proprietário de imóvel', async () => {
    const agency = await seedFullAgency()

    const response = await createUser(agency.ownerToken, 'AGENT')

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('PLAN_LIMIT_REACHED')
    expect(await countBrokers(agency.tenantId)).toBe(2)
    expect((await createUser(agency.ownerToken, 'PROPERTY_OWNER')).status).toBe(201)
  })

  it('recusa promover o proprietário de imóvel a corretor com a imobiliária cheia', async () => {
    const agency = await seedFullAgency()

    const response = await PATCH(
      new NextRequest(`http://localhost/api/auth/users/${agency.propertyOwnerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'AGENT' }),
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${agency.ownerToken}`,
        },
      }),
      { params: Promise.resolve({ id: agency.propertyOwnerId }) },
    )

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('PLAN_LIMIT_REACHED')
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: agency.propertyOwnerId } })).role,
    ).toBe('PROPERTY_OWNER')
  })
})
