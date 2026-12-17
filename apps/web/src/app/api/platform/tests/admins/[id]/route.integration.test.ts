import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { DELETE, GET, PATCH } from '../../../admins/[id]/route'

describe('/api/platform/admins/[id] (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string
  let targetId: string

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

    const target = await prisma.platformAdmin.create({
      data: {
        name: 'Alvo Teste',
        email: `alvo-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
      },
    })
    targetId = target.id
  })

  afterAll(async () => {
    await prisma.platformAdminRefreshToken.deleteMany({
      where: { platformAdminId: { in: [actorId, targetId] } },
    })
    await prisma.platformAdmin.deleteMany({ where: { id: { in: [actorId, targetId] } } })
    await prisma.$disconnect()
  })

  function buildRequest(method: string, body?: unknown, token?: string): NextRequest {
    return new NextRequest(`http://localhost/api/platform/admins/${targetId}`, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  it('GET returns 200 and the platform admin when authenticated', async () => {
    const response = await GET(buildRequest('GET', undefined, actorToken), {
      params: Promise.resolve({ id: targetId }),
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.admin.id).toBe(targetId)
  })

  it('GET returns 404 for an unknown id', async () => {
    const response = await GET(buildRequest('GET', undefined, actorToken), {
      params: Promise.resolve({ id: 'inexistente' }),
    })

    expect(response.status).toBe(404)
  })

  it('PATCH updates the name when authenticated', async () => {
    const response = await PATCH(buildRequest('PATCH', { name: 'Nome Atualizado' }, actorToken), {
      params: Promise.resolve({ id: targetId }),
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.admin.name).toBe('Nome Atualizado')
  })

  it('DELETE deactivates the target when authenticated and the actor is not the target', async () => {
    const response = await DELETE(buildRequest('DELETE', undefined, actorToken), {
      params: Promise.resolve({ id: targetId }),
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.admin.active).toBe(false)
  })

  it('PATCH reactivates the target when authenticated', async () => {
    const response = await PATCH(buildRequest('PATCH', { active: true }, actorToken), {
      params: Promise.resolve({ id: targetId }),
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.admin.active).toBe(true)
  })

  it('PATCH does not allow deactivating the target', async () => {
    const response = await PATCH(buildRequest('PATCH', { active: false }, actorToken), {
      params: Promise.resolve({ id: targetId }),
    })

    expect(response.status).toBe(400)
  })

  it('DELETE returns 400 when the actor tries to deactivate themselves', async () => {
    const response = await DELETE(buildRequest('DELETE', undefined, actorToken), {
      params: Promise.resolve({ id: actorId }),
    })
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('CANNOT_DEACTIVATE_SELF')
  })
})
