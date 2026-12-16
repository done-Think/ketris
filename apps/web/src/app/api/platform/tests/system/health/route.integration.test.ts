import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { GET } from '../../../system/health/route'

describe('GET /api/platform/system/health (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string

  beforeAll(async () => {
    const actor = await prisma.platformAdmin.create({
      data: {
        name: 'Ator Saúde',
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
    await prisma.platformAdmin.delete({ where: { id: actorId } })
    await prisma.$disconnect()
  })

  function buildRequest(token?: string) {
    return new NextRequest('http://localhost/api/platform/system/health', {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
  }

  it('returns 401 without a platform admin token', async () => {
    const response = await GET(buildRequest())

    expect(response.status).toBe(401)
  })

  it('measures the real database and reports the server uptime', async () => {
    const response = await GET(buildRequest(actorToken))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.database.status).toBe('up')
    expect(json.database.latencyMs).toEqual(expect.any(Number))
    expect(json.database.latencyMs).toBeGreaterThanOrEqual(0)
    expect(json.serverUptimeSeconds).toBeGreaterThanOrEqual(0)
    expect(new Date(json.checkedAt).getTime()).toBeGreaterThan(Date.now() - 60_000)
    expect(json.errorTracking).toHaveProperty('configured')
  })
})
