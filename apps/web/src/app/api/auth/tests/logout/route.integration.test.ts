import { randomUUID } from 'node:crypto'

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as login } from '../../login/route'
import { POST as refresh } from '../../refresh/route'
import { POST as logout } from '../../logout/route'
import { GET as listUsers } from '../../users/route'

describe('POST /api/auth/logout (integration)', () => {
  const tenantSlug = `test-tenant-${randomUUID()}`
  const email = `logout-${randomUUID()}@ketris.dev`
  const password = 'senha-correta-123'
  let tenantId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Logout', slug: tenantSlug },
    })
    tenantId = tenant.id

    await prisma.user.create({
      data: {
        tenantId,
        name: 'Logout Teste',
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'OWNER',
      },
    })
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(url: string, body: unknown): NextRequest {
    return new NextRequest(url, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  async function loginAndGetRefreshToken(): Promise<string> {
    const response = await login(
      buildRequest('http://localhost/api/auth/login', { email, password }),
    )
    const json = await response.json()
    return json.refreshToken
  }

  it('returns 204 and revokes the refresh token (it can no longer be used to refresh)', async () => {
    const refreshToken = await loginAndGetRefreshToken()

    const logoutResponse = await logout(
      buildRequest('http://localhost/api/auth/logout', { refreshToken }),
    )
    expect(logoutResponse.status).toBe(204)

    const refreshResponse = await refresh(
      buildRequest('http://localhost/api/auth/refresh', { refreshToken }),
    )
    const refreshJson = await refreshResponse.json()

    expect(refreshResponse.status).toBe(401)
    expect(refreshJson.error.code).toBe('INVALID_REFRESH_TOKEN')
  })

  it('invalidates the access token issued before logout (401 on protected routes)', async () => {
    const loginResponse = await login(
      buildRequest('http://localhost/api/auth/login', { email, password }),
    )
    const { accessToken, refreshToken } = await loginResponse.json()
    const listWith = () =>
      listUsers(
        new NextRequest('http://localhost/api/auth/users', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      )

    expect((await listWith()).status).toBe(200)

    await logout(buildRequest('http://localhost/api/auth/logout', { refreshToken }))

    expect((await listWith()).status).toBe(401)
  })

  it('returns 204 even for a refresh token that never existed (idempotent)', async () => {
    const response = await logout(
      buildRequest('http://localhost/api/auth/logout', { refreshToken: 'token-que-nao-existe' }),
    )

    expect(response.status).toBe(204)
  })

  it('returns 400 when the body fails Zod validation', async () => {
    const response = await logout(buildRequest('http://localhost/api/auth/logout', {}))
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('VALIDATION_ERROR')
  })
})
