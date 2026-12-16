import { randomUUID } from 'node:crypto'

import type { TenantAccountType, UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { GET } from '../route'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')
const plan = (accountType: TenantAccountType, includedUnits: number, extraUnitPrice: number) => ({
  accountType,
  monthlyPrice: 49.99,
  includedUnits,
  extraUnitPrice,
  createdAt: updatedAt,
  updatedAt,
  updatedBy: null,
})

describe('GET /api/tenants/current/plan (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function seedAccount(accountType: TenantAccountType, properties: number) {
    const tenant = await prisma.tenant.create({
      data: { name: `Conta ${accountType}`, slug: `current-plan-${randomUUID()}`, accountType },
    })
    tenantIds.push(tenant.id)
    const token = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@current-plan.test`,
          passwordHash: 'hash-fake',
          role,
        },
      })
      return tokenService.sign({
        id: user.id,
        tenantId: user.tenantId,
        name: user.name,
        email: user.email,
        role: user.role,
        active: user.active,
        membershipApprovedAt: user.membershipApprovedAt,
      })
    }
    const ownerToken = await token('OWNER')
    const owner = await prisma.user.findFirstOrThrow({
      where: { tenantId: tenant.id, role: 'OWNER' },
    })
    await prisma.property.createMany({
      data: Array.from({ length: properties }, (_, index) => ({
        tenantId: tenant.id,
        responsibleId: owner.id,
        title: `Imóvel ${index}`,
        purpose: 'RENT' as const,
        type: 'HOUSE' as const,
        price: 2000,
        status: 'DRAFT' as const,
      })),
    })

    return { ownerToken, token }
  }

  function read(token: string) {
    return GET(
      new NextRequest('http://localhost/api/tenants/current/plan', {
        headers: { authorization: `Bearer ${token}` },
      }),
    )
  }

  beforeAll(() => {
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      plan('INDIVIDUAL', 5, 0),
      plan('BROKER', 5, 9.99),
      plan('AGENCY', 10, 19.99),
    ])
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('shows the owner the plan and the usage of their own account only', async () => {
    const account = await seedAccount('INDIVIDUAL', 4)
    await seedAccount('INDIVIDUAL', 1)

    const response = await read(account.ownerToken)

    expect(response.status).toBe(200)
    expect((await response.json()).plan).toMatchObject({
      accountType: 'INDIVIDUAL',
      monthlyPrice: 49.99,
      extraUnitPrice: 0,
      capacity: {
        usageUnit: 'PROPERTIES',
        used: 4,
        includedUnits: 5,
        remainingUnits: 1,
        blocksOverage: true,
        state: 'NEAR_LIMIT',
      },
      monthlyCharge: { total: 49.99 },
    })
  })

  it('counts the brokers in the agency', async () => {
    const agency = await seedAccount('AGENCY', 3)
    await agency.token('AGENT')

    const body = await (await read(agency.ownerToken)).json()

    expect(body.plan.capacity).toMatchObject({ usageUnit: 'BROKERS', used: 2, state: 'AVAILABLE' })
  })

  it.each(['AGENT', 'PROPERTY_OWNER', 'RENTER'] as const)('answers 403 for %s', async (role) => {
    const agency = await seedAccount('AGENCY', 0)

    const response = await read(await agency.token(role))

    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('FORBIDDEN')
  })

  it('answers 401 without a token', async () => {
    const response = await GET(new NextRequest('http://localhost/api/tenants/current/plan'))

    expect(response.status).toBe(401)
  })
})
