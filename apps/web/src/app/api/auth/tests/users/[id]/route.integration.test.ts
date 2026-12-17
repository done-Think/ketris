import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'

import { DELETE, GET, PATCH } from '../../../users/[id]/route'

describe('/api/auth/users/[id] (integration)', () => {
  const tenantSlug = `test-tenant-${randomUUID()}`
  const tokenService = new JoseTokenService()
  let tenantId: string
  let adminId: string
  let adminToken: string
  let agentToken: string
  let targetId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Users Id', slug: tenantSlug },
    })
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
    adminId = admin.id

    const agent = await prisma.user.create({
      data: {
        tenantId,
        name: 'Agente Teste',
        email: `agent-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })

    const target = await prisma.user.create({
      data: {
        tenantId,
        name: 'Alvo Teste',
        email: `alvo-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    targetId = target.id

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

  function buildRequest(method: string, id: string, body?: unknown, token?: string): NextRequest {
    return new NextRequest(`http://localhost/api/auth/users/${id}`, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  function context(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  describe('GET', () => {
    it('returns 200 with the user when the actor is OWNER', async () => {
      const response = await GET(
        buildRequest('GET', targetId, undefined, adminToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.user.id).toBe(targetId)
    })

    it('returns 404 when the id does not exist', async () => {
      const response = await GET(
        buildRequest('GET', 'id-inexistente', undefined, adminToken),
        context('id-inexistente'),
      )
      const json = await response.json()

      expect(response.status).toBe(404)
      expect(json.error.code).toBe('USER_NOT_FOUND')
    })

    it('returns the other OWNER of the same tenant to the authenticated owner', async () => {
      const response = await GET(
        buildRequest('GET', adminId, undefined, adminToken),
        context(adminId),
      )

      expect(response.status).toBe(200)
    })

    it('returns 403 when the actor is not OWNER', async () => {
      const response = await GET(
        buildRequest('GET', targetId, undefined, agentToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error.code).toBe('FORBIDDEN')
    })
  })

  describe('PATCH', () => {
    it('updates name and role when the actor is OWNER', async () => {
      const response = await PATCH(
        buildRequest('PATCH', targetId, { name: 'Alvo Renomeado', role: 'OWNER' }, adminToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.user.name).toBe('Alvo Renomeado')
      expect(json.user.role).toBe('OWNER')
    })

    it('rejects role ADMIN in the body (the schema does not accept it)', async () => {
      const response = await PATCH(
        buildRequest('PATCH', targetId, { role: 'ADMIN' }, adminToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.code).toBe('VALIDATION_ERROR')
    })

    it('returns 403 when the actor is not OWNER', async () => {
      const response = await PATCH(
        buildRequest('PATCH', targetId, { name: 'X' }, agentToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error.code).toBe('FORBIDDEN')
    })
  })

  describe('DELETE', () => {
    it('deactivates the user (soft delete) and returns active: false', async () => {
      const toDeactivate = await prisma.user.create({
        data: {
          tenantId,
          name: 'Para Desativar',
          email: `desativar-${randomUUID()}@ketris.dev`,
          passwordHash: 'hash-fake',
          role: 'AGENT',
        },
      })

      const response = await DELETE(
        buildRequest('DELETE', toDeactivate.id, undefined, adminToken),
        context(toDeactivate.id),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.user.active).toBe(false)

      const stillExists = await prisma.user.findUnique({ where: { id: toDeactivate.id } })
      expect(stillExists).not.toBeNull()
    })

    it('returns 400 when the OWNER tries to deactivate their own account', async () => {
      const response = await DELETE(
        buildRequest('DELETE', adminId, undefined, adminToken),
        context(adminId),
      )
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.code).toBe('CANNOT_DEACTIVATE_SELF')
    })

    it('returns 403 when the actor is not OWNER', async () => {
      const response = await DELETE(
        buildRequest('DELETE', targetId, undefined, agentToken),
        context(targetId),
      )
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error.code).toBe('FORBIDDEN')
    })
  })
})
