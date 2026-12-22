import { prisma } from '@server/db/prisma'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { GET as providerReviews } from '../../providers/[id]/reviews/route'
import { GET as listProviders } from '../../providers/route'
import { POST as rate } from '../../tickets/[id]/review/route'
import { setupMaintenanceIntegration } from '../fixtures/maintenance-api'

const agencyScores = (score: number) =>
  ['QUALITY', 'DEADLINE', 'PRICE'].map((criterion) => ({ criterion, score }))
const renterScores = (score: number) =>
  ['SERVICE', 'RESOLUTION'].map((criterion) => ({ criterion, score }))

describe('/api/maintenance provider ratings (database integration)', () => {
  const env = setupMaintenanceIntegration()
  const { request, context, create } = env

  async function provider(name: string) {
    return prisma.maintenanceProvider.create({
      data: { tenantId: env.fixture.tenant.id, name, fingerprint: randomUUID() },
    })
  }

  async function ratedTicket(
    providerId: string,
    ratings: { token: string; scores: unknown[]; comment?: string }[],
  ) {
    const id = await create()
    await prisma.maintenanceTicket.update({
      where: { id },
      data: { status: 'RESOLVED', resolvedAt: new Date(), providerId, providerName: 'Prestador' },
    })
    for (const { token, ...body } of ratings) {
      const response = await rate(request(`tickets/${id}/review`, 'POST', token, body), context(id))
      expect(response.status).toBe(201)
    }
  }

  async function list(token: string, query: string) {
    const response = await listProviders(request(`providers?${query}`, 'GET', token))
    expect(response.status).toBe(200)
    return response.json()
  }

  async function catalog() {
    const prefix = `Rated ${randomUUID().slice(0, 8)}`
    const [ana, beto, caio, duda] = await Promise.all(
      ['Ana', 'Beto', 'Caio', 'Duda'].map((name) => provider(`${prefix} ${name}`)),
    )
    const { admin, renter } = env.fixture
    await ratedTicket(ana.id, [
      { token: admin.token, scores: agencyScores(3), comment: 'Demorou, mas resolveu.' },
      { token: renter.token, scores: renterScores(5), comment: 'Muito educado.' },
    ])
    await ratedTicket(beto.id, [{ token: admin.token, scores: agencyScores(5) }])
    await ratedTicket(caio.id, [{ token: admin.token, scores: agencyScores(4) }])
    await ratedTicket(caio.id, [{ token: admin.token, scores: agencyScores(5) }])
    return { prefix, ana, beto, caio, duda }
  }

  it('shows each provider rating in the management list, still ordered by name', async () => {
    const { prefix } = await catalog()
    const page = await list(env.fixture.admin.token, `search=${encodeURIComponent(prefix)}`)

    expect(
      page.items.map(({ name, rating }: { name: string; rating: unknown }) => [
        name.replace(`${prefix} `, ''),
        rating,
      ]),
    ).toEqual([
      ['Ana', { average: 4, reviewCount: 2, reviewedTicketCount: 1, lowRatingAlert: false }],
      ['Beto', { average: 5, reviewCount: 1, reviewedTicketCount: 1, lowRatingAlert: false }],
      ['Caio', { average: 4.5, reviewCount: 2, reviewedTicketCount: 2, lowRatingAlert: false }],
      ['Duda', { average: null, reviewCount: 0, reviewedTicketCount: 0, lowRatingAlert: false }],
    ])
  })

  it('orders the provider choice of a ticket by rating across pages, unrated last', async () => {
    const { prefix } = await catalog()
    const ticketId = await create()
    const query = `ticketId=${ticketId}&search=${encodeURIComponent(prefix)}&pageSize=3`

    const first = await list(env.fixture.admin.token, `${query}&page=1`)
    const second = await list(env.fixture.admin.token, `${query}&page=2`)

    expect(first).toMatchObject({ totalCount: 4, page: 1, pageSize: 3 })
    expect(
      [...first.items, ...second.items].map(({ name }: { name: string }) =>
        name.replace(`${prefix} `, ''),
      ),
    ).toEqual(['Beto', 'Caio', 'Ana', 'Duda'])
  })

  it('shows the provider detail without author names to the agency team only', async () => {
    const { ana } = await catalog()
    const read = (token: string, id = ana.id) =>
      providerReviews(request(`providers/${id}/reviews`, 'GET', token), context(id))

    const response = await read(env.fixture.agent.token)
    expect(response.status).toBe(200)
    const detail = await response.json()
    expect(detail).toMatchObject({
      rating: { average: 4, reviewCount: 2, reviewedTicketCount: 1 },
      criteria: [
        { criterion: 'QUALITY', average: 3, count: 1 },
        { criterion: 'DEADLINE', average: 3, count: 1 },
        { criterion: 'PRICE', average: 3, count: 1 },
        { criterion: 'SERVICE', average: 5, count: 1 },
        { criterion: 'RESOLUTION', average: 5, count: 1 },
      ],
    })
    expect(detail.comments).toEqual([
      expect.objectContaining({ comment: 'Muito educado.', authorRole: 'RENTER', score: 5 }),
      expect.objectContaining({ comment: 'Demorou, mas resolveu.', authorRole: 'OWNER', score: 3 }),
    ])
    expect(JSON.stringify(detail)).not.toContain(env.fixture.renter.email)
    expect(Object.keys(detail.comments[0]).sort()).toEqual([
      'authorRole',
      'comment',
      'createdAt',
      'id',
      'score',
    ])

    for (const token of [env.fixture.owner.token, env.fixture.renter.token])
      expect((await read(token)).status).toBe(403)
    for (const response of [
      await read(env.other.admin.token),
      await read(env.fixture.admin.token, 'missing'),
    ]) {
      expect(response.status).toBe(404)
      expect((await response.json()).error.code).toBe('MAINTENANCE_PROVIDER_NOT_FOUND')
    }
  })
})
