import { randomUUID } from 'node:crypto'
import type { UserRole } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll } from 'vitest'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '@server/instagram/infrastructure/prisma-instagram.repository'
import { connection } from '@server/instagram/tests/fixtures/instagram'

export const instagramApiOrigin = 'https://ketris.example/api/instagram'

export function instagramRequest(
  path: string,
  token?: string,
  init: ConstructorParameters<typeof NextRequest>[1] = {},
) {
  const headers = new Headers(init.headers)
  if (token) headers.set('authorization', `Bearer ${token}`)
  return new NextRequest(`${instagramApiOrigin}${path}`, { ...init, headers })
}

export function setupInstagramApi() {
  const tokens = new JoseTokenService()
  const repository = new PrismaInstagramRepository()
  const tenantIds: string[] = []
  let fixture: Awaited<ReturnType<typeof createFixture>>

  async function createFixture() {
    const tenant = await prisma.tenant.create({
      data: { name: 'Instagram routes', slug: `instagram-routes-${randomUUID()}` },
    })
    const foreign = await prisma.tenant.create({
      data: { name: 'Instagram other tenant', slug: `instagram-foreign-${randomUUID()}` },
    })
    tenantIds.push(tenant.id, foreign.id)
    async function actor(role: UserRole, tenantId = tenant.id) {
      const user = await prisma.user.create({
        data: {
          tenantId,
          role,
          name: `${role} Instagram tester`,
          email: `${randomUUID()}@instagram-routes.example.test`,
          passwordHash: 'test-hash',
          membershipApprovedAt: new Date(),
        },
      })
      return { user, token: await tokens.sign(user) }
    }
    const owner = await actor('OWNER')
    const agent = await actor('AGENT')
    const colleague = await actor('AGENT')
    const renter = await actor('RENTER')
    const outsider = await actor('OWNER', foreign.id)
    return { tenant, foreign, owner, agent, colleague, renter, outsider }
  }

  async function connect(user: { id: string; tenantId: string }, username = 'route-tester') {
    const accountId = randomUUID()
    await repository.saveConnection({
      ...connection(),
      tenantId: user.tenantId,
      connectedBy: user.id,
      accountId,
      oauthUserId: accountId,
      username,
    })
    return accountId
  }

  async function createProperty(responsibleId: string) {
    const property = await prisma.property.create({
      data: {
        tenantId: fixture.tenant.id,
        responsibleId,
        title: 'Instagram route property',
        type: 'APARTMENT',
        purpose: 'SALE',
        price: 500000,
        status: 'PUBLISHED',
      },
    })
    return property.id
  }

  beforeAll(async () => {
    fixture = await createFixture()
  })
  afterAll(async () => {
    await prisma.instagramOAuthState.deleteMany({ where: { tenantId: { in: tenantIds } } })
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
  })

  return {
    repository,
    connect,
    createProperty,
    get fixture() {
      return fixture
    },
  }
}
