import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { POST } from '../../../../tenants/[id]/admins/route'

describe('POST /api/platform/tenants/[id]/admins (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string
  let tenantId: string

  beforeAll(async () => {
    const actor = await prisma.platformAdmin.create({
      data: {
        name: 'Ator Teste',
        email: `ator-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
      },
    })
    actorId = actor.id
    actorToken = await tokenService.sign({
      id: actor.id,
      name: actor.name,
      email: actor.email,
      role: 'ADMIN',
      active: true,
    })

    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Novo', slug: `tenant-admin-${randomUUID()}` },
    })
    tenantId = tenant.id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.platformAdminRefreshToken.deleteMany({ where: { platformAdminId: actorId } })
    await prisma.platformAdmin.delete({ where: { id: actorId } })
    await prisma.$disconnect()
  })

  function buildRequest(body: unknown, token?: string): NextRequest {
    return new NextRequest(`http://localhost/api/platform/tenants/${tenantId}/admins`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  it('creates the tenant admin when authenticated', async () => {
    const email = `admin-${randomUUID()}@ketris.dev`

    const response = await POST(
      buildRequest({ name: 'Admin do Tenant', email, password: 'senha-longa-123' }, actorToken),
      { params: Promise.resolve({ id: tenantId }) },
    )
    const json = await response.json()

    expect(response.status).toBe(201)
    expect(json.user.role).toBe('OWNER')
    expect(json.user.tenantId).toBe(tenantId)
  })

  it('allows creating a second admin for the same tenant (no single-window restriction)', async () => {
    const email = `segundo-admin-${randomUUID()}@ketris.dev`

    const response = await POST(
      buildRequest({ name: 'Segundo Admin', email, password: 'senha-longa-123' }, actorToken),
      { params: Promise.resolve({ id: tenantId }) },
    )

    expect(response.status).toBe(201)
  })

  it('returns 401 without an Authorization header', async () => {
    const response = await POST(
      buildRequest({
        name: 'X',
        email: `x-${randomUUID()}@ketris.dev`,
        password: 'senha-longa-123',
      }),
      { params: Promise.resolve({ id: tenantId }) },
    )

    expect(response.status).toBe(401)
  })

  it('returns 404 for an unknown tenant', async () => {
    const response = await POST(
      buildRequest(
        { name: 'X', email: `x-${randomUUID()}@ketris.dev`, password: 'senha-longa-123' },
        actorToken,
      ),
      { params: Promise.resolve({ id: 'inexistente' }) },
    )

    expect(response.status).toBe(404)
  })

  it('never appears in the public OpenAPI contract (it is tenant admin creation)', async () => {
    const { generateOpenApiDocument } = await import('@server/openapi/registry')
    const document = generateOpenApiDocument()

    expect(document.paths).not.toHaveProperty('/platform/tenants/{id}/admins')
  })
})
