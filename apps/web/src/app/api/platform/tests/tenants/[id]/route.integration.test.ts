import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { GET } from '../../../tenants/[id]/route'

describe('GET /api/platform/tenants/[id] (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let adminId: string
  let token: string
  let tenantId: string
  const slug = `detalhe-${randomUUID()}`

  beforeAll(async () => {
    const admin = await prisma.platformAdmin.create({
      data: {
        name: 'Leitor',
        email: `leitor-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    adminId = admin.id
    token = await tokenService.sign({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: 'AGENT',
      active: true,
    })
    tenantId = (
      await prisma.tenant.create({
        data: {
          name: 'Tenant Detalhe',
          slug,
          accountType: 'AGENCY',
          status: 'ACTIVE',
          accessUntil: new Date('2027-04-10T00:00:00.000Z'),
        },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.platformAdmin.delete({ where: { id: adminId } })
    await prisma.$disconnect()
  })

  function get(id: string, auth = true) {
    return GET(
      new NextRequest(`http://localhost/api/platform/tenants/${id}`, {
        headers: auth ? { authorization: `Bearer ${token}` } : {},
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  it('returns a tenant with the monthly fee to any platform admin', async () => {
    const response = await get(tenantId)
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.tenant).toMatchObject({ id: tenantId, slug, accountType: 'AGENCY' })
    expect(json.tenant).toHaveProperty('monthlyCharge')
    expect(json.tenant.accessUntil).toBe('2027-04-10')
  })

  it('responds 404 for an unknown tenant and 401 without a token', async () => {
    expect((await get('inexistente')).status).toBe(404)
    expect((await get(tenantId, false)).status).toBe(401)
  })
})
