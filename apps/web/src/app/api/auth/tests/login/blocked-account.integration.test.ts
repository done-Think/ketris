import { randomUUID } from 'node:crypto'

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { authContainer } from '@server/auth/container'
import { prisma } from '@server/db/prisma'

import { POST as login } from '../../login/route'
import { POST as refresh } from '../../refresh/route'

describe('POST /api/auth/login with blocked and overdue accounts (integration)', () => {
  const password = 'senha-correta-123'
  const blockedEmail = `blocked-${randomUUID()}@ketris.dev`
  const overdueEmail = `overdue-${randomUUID()}@ketris.dev`
  const sharedEmail = `shared-${randomUUID()}@ketris.dev`
  const refreshEmail = `blocked-refresh-${randomUUID()}@ketris.dev`
  const tenantIds: string[] = []
  let blockedTenantId: string
  let blockedUserId: string
  let refreshTenantId: string

  async function createTenant(
    status: 'ACTIVE' | 'SUSPENDED' | 'BLOCKED',
    name: string,
  ): Promise<string> {
    const tenant = await prisma.tenant.create({
      data: { name, slug: `test-tenant-${randomUUID()}`, status },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  async function createOwner(tenantId: string, email: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Dono',
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'OWNER',
      },
    })
    return user.id
  }

  beforeAll(async () => {
    blockedTenantId = await createTenant('BLOCKED', 'Conta Bloqueada')
    blockedUserId = await createOwner(blockedTenantId, blockedEmail)

    await createOwner(await createTenant('SUSPENDED', 'Conta Atrasada'), overdueEmail)

    await createOwner(await createTenant('ACTIVE', 'Conta Ativa'), sharedEmail)
    await createOwner(blockedTenantId, sharedEmail)

    refreshTenantId = await createTenant('ACTIVE', 'Conta Refresh')
    await createOwner(refreshTenantId, refreshEmail)
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  function buildRequest(url: string, body: unknown): NextRequest {
    return new NextRequest(url, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  function loginRequest(body: unknown): NextRequest {
    return buildRequest('http://localhost/api/auth/login', body)
  }

  it('returns ACCOUNT_BLOCKED with a contact token for the right password', async () => {
    const response = await login(loginRequest({ email: blockedEmail, password }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual({ outcome: 'ACCOUNT_BLOCKED', contactToken: expect.any(String) })
    await expect(
      authContainer.blockedContactTokenService.verify(json.contactToken),
    ).resolves.toEqual({ userId: blockedUserId })
    expect(json).not.toHaveProperty('accessToken')
  })

  it('does not reveal the block for a wrong password', async () => {
    const response = await login(loginRequest({ email: blockedEmail, password: 'senha-errada' }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('asks for the account first when the email belongs to more than one account', async () => {
    const response = await login(loginRequest({ email: sharedEmail, password }))
    const json = await response.json()

    expect(json.outcome).toBe('SELECT_TENANT')

    const chosen = await login(
      loginRequest({ email: sharedEmail, password, tenantId: blockedTenantId }),
    )
    expect((await chosen.json()).outcome).toBe('ACCOUNT_BLOCKED')
  })

  it('lets an overdue account sign in', async () => {
    const response = await login(loginRequest({ email: overdueEmail, password }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(typeof json.accessToken).toBe('string')
  })

  it('ends the session of an account blocked after login on the next refresh', async () => {
    const signIn = await login(loginRequest({ email: refreshEmail, password }))
    const { refreshToken } = await signIn.json()
    await prisma.tenant.update({ where: { id: refreshTenantId }, data: { status: 'BLOCKED' } })

    const response = await refresh(
      buildRequest('http://localhost/api/auth/refresh', { refreshToken }),
    )
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_REFRESH_TOKEN')
  })
})
