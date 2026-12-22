import { prisma } from '@server/db/prisma'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { GET as listProviders } from '../../providers/route'
import { PATCH, POST } from '../../tickets/[id]/review/route'
import { setupMaintenanceIntegration } from '../fixtures/maintenance-api'

const agencyScores = (score: number) =>
  ['QUALITY', 'DEADLINE', 'PRICE'].map((criterion) => ({ criterion, score }))
const renterScores = (score: number) =>
  ['SERVICE', 'RESOLUTION'].map((criterion) => ({ criterion, score }))

describe('/api/maintenance low rating alert (database integration)', () => {
  const env = setupMaintenanceIntegration()
  const { request, context, create } = env

  async function completedTicket(providerId: string) {
    const id = await create()
    await prisma.maintenanceTicket.update({
      where: { id },
      data: { status: 'RESOLVED', resolvedAt: new Date(), providerId, providerName: 'Prestador' },
    })
    return id
  }

  async function send(handler: typeof POST, id: string, token: string, scores: unknown[]) {
    const method = handler === POST ? 'POST' : 'PATCH'
    const response = await handler(
      request(`tickets/${id}/review`, method, token, { scores }),
      context(id),
    )
    expect(response.status).toBe(method === 'POST' ? 201 : 200)
  }

  function alerts(providerName: string) {
    return prisma.userNotification.findMany({
      where: {
        tenantId: env.fixture.tenant.id,
        kind: 'MAINTENANCE_PROVIDER_LOW_RATINGS',
        params: { path: ['provider'], equals: providerName },
      },
      select: { userId: true, params: true },
    })
  }

  it('warns the agency management once when two low ratings come in a row', async () => {
    const name = `Alert ${randomUUID().slice(0, 8)}`
    const provider = await prisma.maintenanceProvider.create({
      data: { tenantId: env.fixture.tenant.id, name, fingerprint: randomUUID() },
    })
    const { admin, renter } = env.fixture
    const first = await completedTicket(provider.id)
    const second = await completedTicket(provider.id)
    const third = await completedTicket(provider.id)

    await send(POST, first, admin.token, agencyScores(1))
    expect(await alerts(name)).toHaveLength(0)

    await send(POST, first, renter.token, renterScores(2))
    expect(await alerts(name)).toEqual([
      { userId: admin.id, params: { provider: name, count: '2' } },
    ])

    await send(POST, second, admin.token, agencyScores(1))
    await send(PATCH, second, admin.token, agencyScores(1))
    expect(await alerts(name)).toHaveLength(1)

    const page = await listProviders(
      request(`providers?search=${encodeURIComponent(name)}`, 'GET', admin.token),
    )
    expect((await page.json()).items[0].rating).toMatchObject({ lowRatingAlert: true })

    await send(PATCH, second, admin.token, agencyScores(5))
    await send(POST, second, renter.token, renterScores(1))
    expect(await alerts(name)).toHaveLength(1)

    await send(POST, third, admin.token, agencyScores(2))
    expect(await alerts(name)).toHaveLength(2)
  })
})
