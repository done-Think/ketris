import { randomUUID } from 'node:crypto'

import type { TenantStatus, UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { GET } from '../route'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('GET /api/tenants/current/access (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []

  async function tokenFor(
    status: TenantStatus,
    trialEndsAt: Date | null,
    role: UserRole,
    billingExempt = false,
    accessUntil: Date | null = null,
  ) {
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Conta Acesso',
        slug: `current-access-${randomUUID()}`,
        status,
        trialEndsAt,
        accessUntil,
        billingExempt,
      },
    })
    tenantIds.push(tenant.id)
    const user = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Pessoa ${role}`,
        email: `${role.toLowerCase()}-${randomUUID()}@current-access.test`,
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

  const get = (token?: string) =>
    GET(
      new NextRequest('http://localhost/api/tenants/current/access', {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
    )

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('shows the expired trial to the account owner and broker', async () => {
    const trialEndsAt = new Date(Date.now() - DAY_IN_MS)
    for (const role of ['OWNER', 'AGENT'] as const) {
      const response = await get(await tokenFor('TRIAL', trialEndsAt, role))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        access: {
          trialEndsAt: trialEndsAt.toISOString(),
          trialExpired: true,
          suspended: false,
          accessUntil: null,
        },
      })
    }
  })

  it('does not block a running trial or an active account', async () => {
    const running = await get(await tokenFor('TRIAL', new Date(Date.now() + DAY_IN_MS), 'OWNER'))
    const accessUntil = new Date('2999-01-15T00:00:00.000Z')
    const active = await get(await tokenFor('ACTIVE', null, 'OWNER', false, accessUntil))

    expect((await running.json()).access.trialExpired).toBe(false)
    expect(await active.json()).toEqual({
      access: {
        trialEndsAt: null,
        trialExpired: false,
        suspended: false,
        accessUntil: '2999-01-15',
      },
    })
  })

  it('does not block a billing-exempt account even with an expired trial', async () => {
    const trialEndsAt = new Date(Date.now() - DAY_IN_MS)
    const response = await get(await tokenFor('TRIAL', trialEndsAt, 'OWNER', true))

    expect(await response.json()).toEqual({
      access: {
        trialEndsAt: trialEndsAt.toISOString(),
        trialExpired: false,
        suspended: false,
        accessUntil: null,
      },
    })
  })

  it('lets an overdue account read its access and marks it as suspended', async () => {
    const response = await get(await tokenFor('SUSPENDED', null, 'AGENT'))

    expect(response.status).toBe(200)
    expect((await response.json()).access).toMatchObject({ suspended: true, trialExpired: false })
  })

  it('marks an active account whose access date passed as suspended', async () => {
    const response = await get(
      await tokenFor('ACTIVE', null, 'OWNER', false, new Date('2020-01-31T00:00:00.000Z')),
    )

    expect((await response.json()).access).toMatchObject({
      suspended: true,
      accessUntil: '2020-01-31',
    })
  })

  it('responds 401 without a token', async () => {
    expect((await get()).status).toBe(401)
  })
})
