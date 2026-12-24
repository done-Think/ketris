import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { reviewsContainer } from '@server/reviews/container'
import { HmacReviewInvitationTokens } from '@server/reviews/infrastructure/hmac-review-invitation-tokens'

import { GET as getAgency } from '../../agencies/[id]/route'
import { GET as listAgencies } from '../../agencies/route'
import { GET as getBroker } from '../../brokers/[id]/route'

const marker = randomUUID().slice(0, 8)
const tokens = new HmacReviewInvitationTokens()
const tenantIds: string[] = []
const agencies: Record<'top' | 'many' | 'two' | 'none', { tenantId: string; brokerId: string }> = {
  top: { tenantId: '', brokerId: '' },
  many: { tenantId: '', brokerId: '' },
  two: { tenantId: '', brokerId: '' },
  none: { tenantId: '', brokerId: '' },
}

async function createAgency(name: string, publishedAt: Date) {
  const tenant = await prisma.tenant.create({
    data: { name, slug: `rating-directory-${randomUUID()}` },
  })
  tenantIds.push(tenant.id)
  await prisma.agencyPublicProfile.create({
    data: {
      tenantId: tenant.id,
      displayName: `${name} ${marker}`,
      status: 'PUBLISHED',
      publishedAt,
    },
  })
  const broker = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: `Corretor ${name}`,
      email: `rating-directory-${randomUUID()}@ketris.dev`,
      passwordHash: 'x',
      role: 'AGENT',
    },
  })
  await prisma.brokerPublicProfile.create({
    data: {
      userId: broker.id,
      displayName: `Corretor ${name} ${marker}`,
      status: 'PUBLISHED',
      publishedAt,
    },
  })
  return { tenantId: tenant.id, brokerId: broker.id }
}

async function review(agency: { tenantId: string; brokerId: string }, score: number) {
  const start = new Date(Date.now() - 2 * 60 * 60_000)
  const visit = await prisma.agendaEvent.create({
    data: {
      tenantId: agency.tenantId,
      responsibleId: agency.brokerId,
      title: 'Visita',
      type: 'VISIT',
      status: 'COMPLETED',
      start,
      end: new Date(start.getTime() + 60 * 60_000),
      participantName: 'Cliente',
      participantPhone: randomUUID().replace(/\D/g, '').slice(0, 11).padEnd(11, '7'),
    },
  })
  const invitation = await reviewsContainer.issueVisitReviewInvitationUseCase.execute({
    tenantId: agency.tenantId,
    visitId: visit.id,
    brokerId: agency.brokerId,
    recipientName: 'Cliente',
    email: null,
    phone: visit.participantPhone,
    propertyLabel: null,
    visitAt: start,
    actorUserId: agency.brokerId,
  })
  await reviewsContainer.submitInvitationReviewUseCase.execute({
    token: tokens.issue(invitation!.id).token,
    broker: [{ criterion: 'SERVICE', score }],
    agency: [{ criterion: 'SERVICE', score }],
    comment: null,
  })
}

async function list(search: string) {
  const response = await listAgencies(
    new NextRequest(`http://localhost/api/marketplace/agencies?q=${marker}${search}`),
  )
  return { status: response.status, json: await response.json() }
}

const idsOf = (json: { agencies: { id: string }[] }) => json.agencies.map(({ id }) => id)

describe('marketplace directory ratings (integration)', () => {
  beforeAll(async () => {
    agencies.top = await createAgency('Nota Alta', new Date('2026-12-01T10:00:00.000Z'))
    agencies.many = await createAgency('Muitas Notas', new Date('2026-12-02T10:00:00.000Z'))
    agencies.two = await createAgency('Duas Notas', new Date('2026-12-03T10:00:00.000Z'))
    agencies.none = await createAgency('Sem Notas', new Date('2026-12-04T10:00:00.000Z'))
    for (const score of [5, 5, 4]) await review(agencies.top, score)
    for (const score of [4, 3, 3, 3]) await review(agencies.many, score)
    for (const score of [5, 5]) await review(agencies.two, score)
  }, 120_000)

  afterAll(async () => {
    for (const id of tenantIds) await prisma.tenant.delete({ where: { id } })
    await prisma.$disconnect()
  })

  it('shows the rating only from 3 reviews on, in the default recent order', async () => {
    const { status, json } = await list('')

    expect(status).toBe(200)
    expect(idsOf(json)).toEqual([
      agencies.none.tenantId,
      agencies.two.tenantId,
      agencies.many.tenantId,
      agencies.top.tenantId,
    ])
    const ratingOf = (id: string) =>
      json.agencies.find((agency: { id: string }) => agency.id === id).rating
    expect(ratingOf(agencies.top.tenantId)).toEqual({ average: 4.7, count: 3 })
    expect(ratingOf(agencies.many.tenantId)).toEqual({ average: 3.3, count: 4 })
    expect(ratingOf(agencies.two.tenantId)).toBeNull()
    expect(ratingOf(agencies.none.tenantId)).toBeNull()
  })

  it('sorts by best rating and by most reviews before paging, without rating at the end', async () => {
    const best = await list('&sort=rating&pageSize=2')
    const bestPage2 = await list('&sort=rating&pageSize=2&page=2')
    const most = await list('&sort=reviews')

    expect(idsOf(best.json)).toEqual([agencies.top.tenantId, agencies.many.tenantId])
    expect(best.json.totalCount).toBe(4)
    expect(idsOf(bestPage2.json)).toEqual([agencies.none.tenantId, agencies.two.tenantId])
    expect(idsOf(most.json).slice(0, 2)).toEqual([agencies.many.tenantId, agencies.top.tenantId])
  })

  it('the 4 stars filter keeps only rated agencies with 4 or more', async () => {
    const { json } = await list('&minRating=4')

    expect(idsOf(json)).toEqual([agencies.top.tenantId])
    expect(json.totalCount).toBe(1)
  })

  it('rejects an unknown sort and a rating out of range', async () => {
    expect((await list('&sort=price')).status).toBe(400)
    expect((await list('&minRating=6')).status).toBe(400)
  })

  it('the agency and the broker profiles bring the 5 to 1 distribution', async () => {
    const agency = await getAgency(
      new NextRequest(`http://localhost/api/marketplace/agencies/${agencies.many.tenantId}`),
      { params: Promise.resolve({ id: agencies.many.tenantId }) },
    )
    const broker = await getBroker(
      new NextRequest(`http://localhost/api/marketplace/brokers/${agencies.top.brokerId}`),
      { params: Promise.resolve({ id: agencies.top.brokerId }) },
    )
    const withoutRating = await getAgency(
      new NextRequest(`http://localhost/api/marketplace/agencies/${agencies.two.tenantId}`),
      { params: Promise.resolve({ id: agencies.two.tenantId }) },
    )

    expect((await agency.json()).agency).toMatchObject({
      rating: { average: 3.3, count: 4 },
      reviewSummary: {
        average: 3.3,
        count: 4,
        distribution: [0, 1, 3, 0, 0],
        reviewerTypes: [
          { type: 'RENTER', average: null, count: 0 },
          { type: 'LANDLORD', average: null, count: 0 },
          { type: 'VISITOR', average: 3.3, count: 4 },
        ],
        criteria: [],
      },
    })
    expect((await broker.json()).broker).toMatchObject({
      rating: { average: 4.7, count: 3 },
      reviewSummary: { distribution: [2, 1, 0, 0, 0], reviewerTypes: [], criteria: [] },
    })
    expect((await withoutRating.json()).agency).toMatchObject({
      rating: null,
      reviewSummary: null,
    })
  })
})
