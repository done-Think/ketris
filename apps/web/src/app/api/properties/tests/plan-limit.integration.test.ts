import { randomUUID } from 'node:crypto'

import type { TenantAccountType, UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'

import { POST as publish } from '../[id]/publish/route'
import { POST as unpublish } from '../[id]/unpublish/route'
import { POST } from '../route'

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

describe('POST /api/properties with the plan limit (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function seedAccount(accountType: TenantAccountType, properties: number) {
    const tenant = await prisma.tenant.create({
      data: { name: `Conta ${accountType}`, slug: `plan-limit-${randomUUID()}`, accountType },
    })
    tenantIds.push(tenant.id)
    const token = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: `Pessoa ${role}`,
          email: `${role.toLowerCase()}-${randomUUID()}@plan-limit.test`,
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
      data: [
        ...Array.from({ length: properties }, (_, index) => ({ index, status: 'DRAFT' as const })),
        { index: properties, status: 'INACTIVE' as const },
      ].map(({ index, status }) => ({
        tenantId: tenant.id,
        responsibleId: owner.id,
        title: `Imóvel ${index}`,
        purpose: 'RENT' as const,
        type: 'HOUSE' as const,
        price: 2000,
        status,
      })),
    })

    return { tenantId: tenant.id, ownerId: owner.id, ownerToken, token }
  }

  function create(token: string) {
    return POST(
      new NextRequest('http://localhost/api/properties', {
        method: 'POST',
        body: JSON.stringify({ title: 'Casa nova', purpose: 'RENT', type: 'HOUSE', price: 2500 }),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
      }),
    )
  }

  function changeStatus(handler: typeof publish, token: string, id: string) {
    return handler(
      new NextRequest(`http://localhost/api/properties/${id}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  const countProperties = (tenantId: string) =>
    prisma.property.count({ where: { tenantId, status: { not: 'INACTIVE' } } })

  beforeAll(() => {
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      plan('INDIVIDUAL', 2, 0),
      plan('BROKER', 2, 9.99),
      plan('AGENCY', 1, 0),
    ])
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('rejects a new property when a plan without overage is full, without counting the inactive ones', async () => {
    const full = await seedAccount('INDIVIDUAL', 2)

    const response = await create(full.ownerToken)

    expect(response.status).toBe(409)
    expect((await response.json()).error).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      message: 'A conta atingiu o limite de imóveis do plano.',
    })
    expect(await countProperties(full.tenantId)).toBe(2)
  })

  it('rejects republishing an unpublished property when another listing took its slot', async () => {
    const account = await seedAccount('INDIVIDUAL', 1)
    const published = await prisma.property.create({
      data: {
        tenantId: account.tenantId,
        responsibleId: account.ownerId,
        title: 'Casa publicada',
        purpose: 'RENT',
        type: 'HOUSE',
        price: 2000,
        status: 'PUBLISHED',
        address: {
          create: {
            street: 'Rua das Flores',
            number: '10',
            neighborhood: 'Centro',
            city: 'Curitiba',
            state: 'PR',
            zipCode: '80000000',
          },
        },
        media: { create: { url: 'https://example.test/casa.png', type: 'PHOTO', position: 0 } },
      },
    })

    expect((await changeStatus(unpublish, account.ownerToken, published.id)).status).toBe(200)
    expect((await create(account.ownerToken)).status).toBe(201)
    const response = await changeStatus(publish, account.ownerToken, published.id)

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('PLAN_LIMIT_REACHED')
    expect(await prisma.property.findUniqueOrThrow({ where: { id: published.id } })).toMatchObject({
      status: 'INACTIVE',
    })
    expect(await countProperties(account.tenantId)).toBe(2)
  })

  it('does not let the limit of one account affect another account of the same type', async () => {
    await seedAccount('INDIVIDUAL', 2)
    const other = await seedAccount('INDIVIDUAL', 1)

    expect((await create(other.ownerToken)).status).toBe(201)
    expect((await create(other.ownerToken)).status).toBe(409)
    expect(await countProperties(other.tenantId)).toBe(2)
  })

  it('only warns, without blocking, when the plan charges the overage', async () => {
    const broker = await seedAccount('BROKER', 5)

    expect((await create(broker.ownerToken)).status).toBe(201)
  })

  it('does not limit the properties of an agency, which is charged per broker', async () => {
    const agency = await seedAccount('AGENCY', 3)

    expect((await create(await agency.token('AGENT'))).status).toBe(201)
  })

  it('responds 403 to a renter before checking the plan', async () => {
    const full = await seedAccount('INDIVIDUAL', 2)

    const response = await create(await full.token('RENTER'))

    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('FORBIDDEN')
  })
})
