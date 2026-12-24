import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import {
  apiRequest,
  removeModerationSeeds,
  type SeededAgency,
  type SeededVisitReview,
  seedAgency,
  seedVisitReview,
} from '@server/reviews/tests/fixtures/review-moderation-db'

import { GET } from '../../received/route'

let agency: SeededAgency
let otherAgency: SeededAgency
let commented: SeededVisitReview
let silent: SeededVisitReview
let held: SeededVisitReview

async function list(token: string, query: string) {
  const response = await GET(apiRequest(`/reviews/received?${query}`, { token }))
  return { status: response.status, json: await response.json(), response }
}

const idsOf = (json: { items: { id: string }[] }) => json.items.map(({ id }) => id).sort()

describe('GET /api/reviews/received (integration)', () => {
  beforeAll(async () => {
    agency = await seedAgency('Morada Recebidas')
    otherAgency = await seedAgency('Outra Recebidas')
    commented = await seedVisitReview(agency, { score: 5, comment: 'Equipe atenciosa.' })
    silent = await seedVisitReview(agency, { score: 3 })
    held = await seedVisitReview(agency, { score: 1, comment: 'Me liga no 11 98888-7777' })
    await seedVisitReview(otherAgency, { score: 2, comment: 'Outra imobiliária.' })
  }, 60_000)

  afterAll(async () => {
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('the OWNER sees the agency and broker reviews, never cached, without the held ones', async () => {
    const { status, json, response } = await list(agency.owner.token, 'subject=agency')

    expect(status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(idsOf(json)).toEqual(
      [
        commented.agencyReviewId,
        commented.brokerReviewId,
        silent.agencyReviewId,
        silent.brokerReviewId,
      ].sort(),
    )
    expect(idsOf(json)).not.toContain(held.agencyReviewId)
    expect(idsOf(json)).not.toContain(held.brokerReviewId)
    const item = json.items.find(({ id }: { id: string }) => id === commented.agencyReviewId)
    expect(item).toMatchObject({
      subjectType: 'AGENCY',
      subjectName: 'Morada Recebidas',
      reviewerType: 'VISITOR',
      score: 5,
      comment: 'Equipe atenciosa.',
      commentPublic: true,
      reply: null,
      dispute: null,
      permissions: { reply: true, editReply: false, dispute: true },
    })
    expect(item).not.toHaveProperty('authorName')
    const withoutComment = json.items.find(({ id }: { id: string }) => id === silent.agencyReviewId)
    expect(withoutComment.permissions).toEqual({ reply: false, editReply: false, dispute: true })
    const ofBroker = json.items.find(({ id }: { id: string }) => id === commented.brokerReviewId)
    expect(ofBroker).toMatchObject({
      subjectType: 'BROKER',
      subjectName: agency.broker.name,
      permissions: { reply: false, editReply: false, dispute: true },
    })
  })

  it('the broker sees only the own reviews and may answer them', async () => {
    const { status, json } = await list(agency.broker.token, 'subject=broker')

    expect(status).toBe(200)
    expect(idsOf(json)).toEqual([commented.brokerReviewId, silent.brokerReviewId].sort())
    const item = json.items.find(({ id }: { id: string }) => id === commented.brokerReviewId)
    expect(item).toMatchObject({ subjectType: 'BROKER', subjectName: agency.broker.name })
    expect(item.permissions).toEqual({ reply: true, editReply: false, dispute: true })
  })

  it('another broker of the same agency sees an empty list of their own', async () => {
    const { status, json } = await list(agency.otherBroker.token, 'subject=broker')

    expect(status).toBe(200)
    expect(json).toMatchObject({ items: [], total: 0 })
  })

  it('a broker cannot open the agency list', async () => {
    expect((await list(agency.broker.token, 'subject=agency')).status).toBe(403)
  })

  it.each(['renter', 'landlord'] as const)('the %s gets 403 for both lists', async (role) => {
    expect((await list(agency[role].token, 'subject=agency')).status).toBe(403)
    expect((await list(agency[role].token, 'subject=broker')).status).toBe(403)
  })

  it('another agency only sees its own reviews', async () => {
    const { json } = await list(otherAgency.owner.token, 'subject=agency')

    expect(json.total).toBe(2)
    expect(idsOf(json)).not.toContain(commented.agencyReviewId)
    expect(idsOf(json)).not.toContain(commented.brokerReviewId)
    expect(
      json.items.map(({ subjectName }: { subjectName: string }) => subjectName).sort(),
    ).toEqual([otherAgency.broker.name, 'Outra Recebidas'].sort())
  })

  it('filters the unanswered and the disputed ones and pages the result', async () => {
    await prisma.reviewReply.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: commented.agencyReviewId,
        authorUserId: agency.owner.id,
        body: 'Obrigado!',
      },
    })
    await prisma.reviewDispute.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: silent.agencyReviewId,
        requestedById: agency.owner.id,
        reason: 'FAKE',
        details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
      },
    })

    const unanswered = await list(agency.owner.token, 'subject=agency&filter=unanswered')
    const disputed = await list(agency.owner.token, 'subject=agency&filter=disputed')
    const firstPage = await list(agency.owner.token, 'subject=agency&pageSize=1')

    expect(idsOf(unanswered.json)).toEqual([commented.brokerReviewId])
    expect(idsOf(disputed.json)).toEqual([silent.agencyReviewId])
    expect(disputed.json.items[0].dispute).toMatchObject({ reason: 'FAKE', outcome: null })
    expect(firstPage.json).toMatchObject({ total: 4, page: 1, pageSize: 1 })
    expect(firstPage.json.items).toHaveLength(1)
  })

  it('lets the OWNER answer for a broker who left the agency', async () => {
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: false } })

    const { json } = await list(agency.owner.token, 'subject=agency')

    const ofBroker = json.items.find(({ id }: { id: string }) => id === commented.brokerReviewId)
    expect(ofBroker.permissions).toEqual({ reply: true, editReply: false, dispute: true })
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: true } })
  })

  it('answers 401 without login and 400 for an invalid query', async () => {
    expect((await GET(apiRequest('/reviews/received?subject=agency'))).status).toBe(401)
    expect((await list(agency.owner.token, 'subject=provider')).status).toBe(400)
    expect((await list(agency.owner.token, 'subject=agency&pageSize=51')).status).toBe(400)
  })
})
