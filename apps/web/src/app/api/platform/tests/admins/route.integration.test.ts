import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { GET, POST } from '../../admins/route'

describe('/api/platform/admins (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string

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
  })

  afterAll(async () => {
    await prisma.platformAdminRefreshToken.deleteMany({ where: { platformAdminId: actorId } })
    await prisma.platformAdmin.deleteMany({ where: { id: actorId } })
    await prisma.$disconnect()
  })

  function buildRequest(method: string, body?: unknown, token?: string): NextRequest {
    return new NextRequest('http://localhost/api/platform/admins', {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  it('POST returns 201 and the created platform admin when authenticated', async () => {
    const email = `novo-${randomUUID()}@ketris.dev`

    const response = await POST(
      buildRequest(
        'POST',
        { name: 'Novo Admin', email, password: 'senha-longa-123', role: 'ADMIN' },
        actorToken,
      ),
    )
    const json = await response.json()

    expect(response.status).toBe(201)
    expect(json.admin.email).toBe(email)
    expect(json.admin).not.toHaveProperty('passwordHash')

    await prisma.platformAdmin.delete({ where: { id: json.admin.id } })
  })

  it('POST returns 401 without an Authorization header', async () => {
    const response = await POST(
      buildRequest('POST', {
        name: 'X',
        email: `x-${randomUUID()}@ketris.dev`,
        password: 'senha-longa-123',
      }),
    )

    expect(response.status).toBe(401)
  })

  it('GET returns 200 and the platform admin list when authenticated', async () => {
    const response = await GET(buildRequest('GET', undefined, actorToken))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(Array.isArray(json.admins)).toBe(true)
    expect(json.admins.some((admin: { id: string }) => admin.id === actorId)).toBe(true)
  })

  it('GET returns 401 without an Authorization header', async () => {
    const response = await GET(buildRequest('GET'))

    expect(response.status).toBe(401)
  })

  it('POST /platform/admins never appears in the public OpenAPI contract (it is admin creation)', async () => {
    const { generateOpenApiDocument } = await import('@server/openapi/registry')
    const document = generateOpenApiDocument()
    const path = document.paths?.['/platform/admins'] as { post?: unknown } | undefined

    expect(path?.post).toBeUndefined()
  })
})
