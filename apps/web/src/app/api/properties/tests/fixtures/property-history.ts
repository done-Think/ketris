import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, expect } from 'vitest'
import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { POST as create } from '../../route'
import { GET as list } from '../../[id]/history/route'

export function setupPropertyHistoryIntegration() {
  const tokens = new JoseTokenService()
  const tenants: string[] = []
  let agency: string
  let independent: string
  let manager: Awaited<ReturnType<typeof user>>
  let broker: Awaited<ReturnType<typeof user>>
  let outsider: Awaited<ReturnType<typeof user>>
  let foreign: Awaited<ReturnType<typeof user>>
  let independentBroker: Awaited<ReturnType<typeof user>>

  async function user(tenantId: string, role: 'OWNER' | 'AGENT', name: string) {
    const row = await prisma.user.create({
      data: {
        tenantId,
        name,
        role,
        email: `${randomUUID()}@history.example.test`,
        passwordHash: 'test-only',
        membershipApprovedAt: new Date(),
      },
    })
    return { id: row.id, tenantId, token: await tokens.sign(row) }
  }
  function request(token: string, method = 'GET', body?: unknown) {
    return new NextRequest('http://localhost/api/properties', {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'X-Ketris-Api-Version': '3',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  }
  const context = (id: string) => ({ params: Promise.resolve({ id }) })
  const eventContext = (id: string, eventId: string) => ({
    params: Promise.resolve({ id, eventId }),
  })
  async function property(actor = broker) {
    const response = await create(
      request(actor.token, 'POST', {
        title: 'History house',
        description: 'Test property',
        purpose: 'SALE',
        type: 'HOUSE',
        price: 400000,
        address: {
          street: 'Test street',
          number: '1',
          neighborhood: 'Center',
          city: 'Porto Alegre',
          state: 'RS',
          zipCode: '90000000',
        },
        media: [
          {
            url: `/api/properties/media/properties/${actor.tenantId}/original.jpg`,
            type: 'photo',
            position: 0,
          },
        ],
      }),
    )
    expect(response.status).toBe(201)
    return (await response.json()).property
  }
  async function history(id: string, token = manager.token) {
    const response = await list(request(token), context(id))
    expect(response.status).toBe(200)
    return response.json()
  }
  beforeAll(async () => {
    for (const accountType of ['AGENCY', 'BROKER', 'AGENCY'] as const) {
      const row = await prisma.tenant.create({
        data: { name: 'History test', slug: `history-${randomUUID()}`, accountType },
      })
      tenants.push(row.id)
    }
    ;[agency, independent] = tenants
    manager = await user(agency, 'OWNER', 'Maria Gestora')
    broker = await user(agency, 'AGENT', 'Ana Corretora')
    outsider = await user(agency, 'AGENT', 'Outro corretor')
    foreign = await user(tenants[2], 'OWNER', 'Outro gestor')
    independentBroker = await user(independent, 'AGENT', 'Independente')
  })
  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenants } } })
  })

  return {
    tokens,
    user,
    request,
    context,
    eventContext,
    property,
    history,
    get fixture() {
      return { agency, independent, manager, broker, outsider, foreign, independentBroker }
    },
  }
}
