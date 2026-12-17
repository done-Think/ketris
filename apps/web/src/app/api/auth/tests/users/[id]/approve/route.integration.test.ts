import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'

import { POST as login } from '../../../../login/route'
import { PATCH } from '../../../../users/[id]/approve/route'

describe('PATCH /api/auth/users/{id}/approve (integration)', () => {
  const tenantSlug = `test-tenant-approve-${randomUUID()}`
  const tokenService = new JoseTokenService()
  const pendingPassword = 'senha-longa-123'
  let tenantId: string
  let adminToken: string
  let agentToken: string
  let pendingAgentId: string
  let pendingAgentEmail: string
  let adminOnlyTargetId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Approve', slug: tenantSlug },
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

    adminOnlyTargetId = admin.id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(id: string, token?: string): NextRequest {
    return new NextRequest(`http://localhost/api/auth/users/${id}/approve`, {
      method: 'PATCH',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  function context(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  it('returns 403 when the actor is not OWNER', async () => {
    const bcrypt = await import('bcryptjs')
    const pending = await prisma.user.create({
      data: {
        tenantId,
        name: 'Corretor Pendente',
        email: `pendente-${randomUUID()}@ketris.dev`,
        passwordHash: await bcrypt.hash(pendingPassword, 10),
        role: 'AGENT',
        membershipApprovedAt: null,
      },
    })

    const response = await PATCH(buildRequest(pending.id, agentToken), context(pending.id))
    const json = await response.json()

    expect(response.status).toBe(403)
    expect(json.error.code).toBe('FORBIDDEN')
  })

  it('returns 200 without changes when the target membership is already approved', async () => {
    const response = await PATCH(
      buildRequest(adminOnlyTargetId, adminToken),
      context(adminOnlyTargetId),
    )

    expect(response.status).toBe(200)
  })

  it('returns 404 when the id does not exist', async () => {
    const response = await PATCH(
      buildRequest('id-inexistente', adminToken),
      context('id-inexistente'),
    )
    const json = await response.json()

    expect(response.status).toBe(404)
    expect(json.error.code).toBe('USER_NOT_FOUND')
  })

  it('approves the pending membership and the broker can then log in', async () => {
    const bcrypt = await import('bcryptjs')
    pendingAgentEmail = `pendente-${randomUUID()}@ketris.dev`
    const pending = await prisma.user.create({
      data: {
        tenantId,
        name: 'Corretor Pendente',
        email: pendingAgentEmail,
        passwordHash: await bcrypt.hash(pendingPassword, 10),
        role: 'AGENT',
        membershipApprovedAt: null,
      },
    })
    pendingAgentId = pending.id

    const loginBefore = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: pendingAgentEmail, password: pendingPassword }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const loginBeforeJson = await loginBefore.json()
    expect(loginBefore.status).toBe(403)
    expect(loginBeforeJson.error.code).toBe('MEMBERSHIP_PENDING_APPROVAL')

    const response = await PATCH(buildRequest(pendingAgentId, adminToken), context(pendingAgentId))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.user.pendingApproval).toBe(false)

    const loginAfter = await login(
      new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: pendingAgentEmail, password: pendingPassword }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(loginAfter.status).toBe(200)
  })

  it('is idempotent: approving again returns 200 without an error', async () => {
    const response = await PATCH(buildRequest(pendingAgentId, adminToken), context(pendingAgentId))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.user.pendingApproval).toBe(false)
  })
})
