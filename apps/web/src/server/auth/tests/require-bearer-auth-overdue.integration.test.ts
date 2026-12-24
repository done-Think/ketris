import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { authContainer } from '../container'
import { requireBearerAuth } from '../require-bearer-auth'
import type { AuthenticatedUser } from '../types/authenticated-user'

const run = randomUUID()
let tenantId: string
let ownerToken: string
let ownerId: string

function call(method: string, path: string) {
  return requireBearerAuth(
    new NextRequest(`http://localhost${path}`, {
      method,
      headers: { authorization: `Bearer ${ownerToken}` },
    }),
    authContainer.tokenService,
  )
}

describe('requireBearerAuth for an overdue account (integration)', () => {
  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Overdue', slug: `overdue-${run}`, status: 'ACTIVE' },
    })
    tenantId = tenant.id
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Dono Atrasado',
        email: `owner-overdue-${run}@example.test`,
        passwordHash: 'unused',
        role: 'OWNER',
        emailVerifiedAt: new Date(),
        membershipApprovedAt: new Date(),
      },
    })
    ownerId = user.id
    ownerToken = await authContainer.tokenService.sign({ ...user, tenantId } as AuthenticatedUser)
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { tenantId } })
    await prisma.tenant.deleteMany({ where: { id: tenantId } })
  })

  it('blocks an open session as soon as the account becomes overdue', async () => {
    await expect(call('GET', '/api/properties')).resolves.toMatchObject({
      tenantSuspended: false,
    })

    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } })

    await expect(call('GET', '/api/properties')).rejects.toMatchObject({
      status: 409,
      code: 'SUBSCRIPTION_OVERDUE',
    })
    await expect(call('GET', '/api/tenants/current/subscription')).resolves.toMatchObject({
      tenantSuspended: true,
    })
    await expect(call('PATCH', `/api/auth/users/${ownerId}`)).resolves.toMatchObject({
      sub: ownerId,
    })
    await expect(call('GET', '/api/auth/users')).rejects.toMatchObject({
      code: 'SUBSCRIPTION_OVERDUE',
    })
  })
})
