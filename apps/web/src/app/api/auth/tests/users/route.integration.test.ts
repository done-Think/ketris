import { randomUUID } from 'node:crypto'
import { decodeJwt, SignJWT } from 'jose'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'

import { GET, POST } from '../../users/route'

describe('/api/auth/users (integration)', () => {
  const tenantSlug = `test-tenant-${randomUUID()}`
  const tokenService = new JoseTokenService()
  let tenantId: string
  let adminToken: string
  let agentToken: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({ data: { name: 'Tenant Users', slug: tenantSlug } })
    tenantId = tenant.id

    const admin = await prisma.user.create({
      data: {
        tenantId,
        name: 'Admin Teste',
        email: `admin-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })

    const agent = await prisma.user.create({
      data: {
        tenantId,
        name: 'Agente Teste',
        email: `agent-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })

    adminToken = await tokenService.sign({
      id: admin.id,
      tenantId: admin.tenantId,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      active: admin.active,
      membershipApprovedAt: admin.membershipApprovedAt,
    })

    agentToken = await tokenService.sign({
      id: agent.id,
      tenantId: agent.tenantId,
      name: agent.name,
      email: agent.email,
      role: agent.role,
      active: agent.active,
      membershipApprovedAt: agent.membershipApprovedAt,
    })
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(method: string, body: unknown, token?: string): NextRequest {
    return new NextRequest('http://localhost/api/auth/users', {
      method,
      ...(method !== 'GET' ? { body: JSON.stringify(body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  it.each(['legacy-only', 'mixed-equal', 'mixed-conflicting'])(
    'rejects %s signed role claims before creating a user',
    async (format) => {
      const claims = decodeJwt(adminToken)
      const legacy: Record<string, unknown> = {
        ...claims,
        papel: format === 'mixed-conflicting' ? 'AGENT' : claims.role,
      }
      if (format === 'legacy-only') delete legacy.role
      const token = await new SignJWT(legacy)
        .setProtectedHeader({ alg: 'HS256' })
        .setExpirationTime('1h')
        .sign(new TextEncoder().encode(process.env.AUTH_TOKEN_SECRET))
      const before = await prisma.user.count({ where: { tenantId } })
      const response = await POST(
        buildRequest(
          'POST',
          {
            name: 'Retired token rejection',
            email: `retired-${randomUUID()}@example.test`,
            password: 'local-rejection-test-password',
            role: 'AGENT',
          },
          token,
        ),
      )
      expect(response.status).toBe(401)
      expect(await prisma.user.count({ where: { tenantId } })).toBe(before)
    },
  )

  describe('POST', () => {
    it('returns 201 and the created user (English fields, without senhaHash) when the actor is OWNER', async () => {
      const email = `nova-${randomUUID()}@ketris.dev`

      const response = await POST(
        buildRequest(
          'POST',
          { name: 'Novo Agente', email, password: 'senha-longa-123' },
          adminToken,
        ),
      )
      const json = await response.json()

      expect(response.status).toBe(201)
      expect(json.user.email).toBe(email)
      expect(json.user.tenantId).toBe(tenantId)
      expect(json.user.role).toBe('AGENT')
      expect(json.user.active).toBe(true)
      expect(json.user).not.toHaveProperty('passwordHash')
      expect(json.user).not.toHaveProperty('nome')
      expect(json.user).not.toHaveProperty('papel')
      expect(json.user).not.toHaveProperty('ativo')
    })

    it('returns 401 without an Authorization header', async () => {
      const response = await POST(
        buildRequest('POST', {
          name: 'X',
          email: `x-${randomUUID()}@ketris.dev`,
          password: 'senha-longa-123',
        }),
      )
      const json = await response.json()

      expect(response.status).toBe(401)
      expect(json.error.code).toBe('UNAUTHORIZED')
    })

    it('returns 403 when the authenticated actor is not OWNER', async () => {
      const response = await POST(
        buildRequest(
          'POST',
          { name: 'X', email: `x-${randomUUID()}@ketris.dev`, password: 'senha-longa-123' },
          agentToken,
        ),
      )
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error.code).toBe('FORBIDDEN')
    })

    it('returns 409 when a user with the e-mail already exists in this tenant', async () => {
      const email = `duplicado-${randomUUID()}@ketris.dev`

      const first = await POST(
        buildRequest('POST', { name: 'Primeira', email, password: 'senha-longa-123' }, adminToken),
      )
      expect(first.status).toBe(201)

      const second = await POST(
        buildRequest('POST', { name: 'Segunda', email, password: 'outra-senha-123' }, adminToken),
      )
      const json = await second.json()

      expect(second.status).toBe(409)
      expect(json.error.code).toBe('EMAIL_ALREADY_IN_USE')
    })

    it('returns 400 when the body fails Zod validation', async () => {
      const response = await POST(
        buildRequest('POST', { name: '', email: 'nao-e-email', password: '123' }, adminToken),
      )
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.code).toBe('VALIDATION_ERROR')
      expect(json.error.issues.length).toBeGreaterThan(0)
    })

    it('rejects role ADMIN in the body (the schema does not accept it)', async () => {
      const response = await POST(
        buildRequest(
          'POST',
          {
            name: 'Tentativa',
            email: `tentativa-${randomUUID()}@ketris.dev`,
            password: 'senha-longa-123',
            role: 'ADMIN',
          },
          adminToken,
        ),
      )
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('GET', () => {
    it('returns 200 with every user of the tenant, including the owner', async () => {
      const response = await GET(buildRequest('GET', undefined, adminToken))
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(Array.isArray(json.users)).toBe(true)
      expect(json.users.some((user: { role: string }) => user.role === 'OWNER')).toBe(true)
      expect(json.users.some((user: { tenantId: string }) => user.tenantId === tenantId)).toBe(true)
    })

    it('returns 403 when the authenticated actor is not OWNER', async () => {
      const response = await GET(buildRequest('GET', undefined, agentToken))
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error.code).toBe('FORBIDDEN')
    })

    it('returns 401 without an Authorization header', async () => {
      const response = await GET(buildRequest('GET', undefined))
      const json = await response.json()

      expect(response.status).toBe(401)
      expect(json.error.code).toBe('UNAUTHORIZED')
    })
  })
})
