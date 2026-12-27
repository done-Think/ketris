import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { reviewsContainer } from '@server/reviews/container'
import {
  apiRequest,
  removeModerationSeeds,
  routeParams,
  type SeededAgency,
  type SeededVisitReview,
  seedAgency,
  seedVisitReview,
} from '@server/reviews/tests/fixtures/review-moderation-db'

import { GET as getAgency } from '../../agencies/[id]/route'
import { GET as listAgencyComments } from '../../agencies/[id]/reviews/route'
import { GET as listBrokerComments } from '../../brokers/[id]/reviews/route'
import { POST as report } from '../../reviews/[id]/reports/route'

const IP_HEADER = 'x-test-client-ip'
let agency: SeededAgency
let hiddenAgency: SeededAgency
let clean: SeededVisitReview
let answered: SeededVisitReview
let extra: SeededVisitReview[]
let held: SeededVisitReview
let silent: SeededVisitReview
let legacy: SeededVisitReview
let removed: SeededVisitReview
let commentHidden: SeededVisitReview
let unpublished: SeededVisitReview
let previousIpHeader: string | undefined

async function agencyComments(id: string, query = '') {
  const response = await listAgencyComments(
    apiRequest(`/marketplace/agencies/${id}/reviews${query}`),
    routeParams({ id }),
  )
  return { status: response.status, json: await response.json() }
}

async function brokerComments(id: string) {
  const response = await listBrokerComments(
    apiRequest(`/marketplace/brokers/${id}/reviews`),
    routeParams({ id }),
  )
  return { status: response.status, json: await response.json() }
}

function reportFrom(ip: string, id: string, body: unknown = { reason: 'OFFENSIVE' }) {
  return report(
    apiRequest(`/marketplace/reviews/${id}/reports`, {
      method: 'POST',
      body,
      headers: { [IP_HEADER]: ip },
    }),
    routeParams({ id }),
  )
}

const idsOf = (json: { items: { id: string }[] }) => json.items.map(({ id }) => id).sort()
function randomIp(): string {
  const hex = randomUUID().replace(/-/g, '')
  const groups = [0, 4, 8, 12, 16, 20].map((start) => hex.slice(start, start + 4))
  return ['2001', 'db8', ...groups].join(':')
}

describe('public review comments on the marketplace (integration)', () => {
  beforeAll(async () => {
    previousIpHeader = process.env.TRUSTED_CLIENT_IP_HEADER
    process.env.TRUSTED_CLIENT_IP_HEADER = IP_HEADER
    agency = await seedAgency('Morada Pública')
    hiddenAgency = await seedAgency('Morada Rascunho', { published: false })
    clean = await seedVisitReview(agency, { score: 5, comment: 'Equipe atenciosa.' })
    answered = await seedVisitReview(agency, { score: 4, comment: 'Gostei da visita.' })
    extra = [
      await seedVisitReview(agency, { score: 4, comment: 'Corretor pontual.' }),
      await seedVisitReview(agency, { score: 4, comment: 'Imóvel como nas fotos.' }),
    ]
    held = await seedVisitReview(agency, { score: 1, comment: 'Me liga no 11 98888-7777' })
    silent = await seedVisitReview(agency, { score: 3 })
    legacy = await seedVisitReview(agency, { score: 2, comment: 'Comentário antigo interno.' })
    removed = await seedVisitReview(agency, { score: 1, comment: 'Removida pela moderação.' })
    commentHidden = await seedVisitReview(agency, { score: 2, comment: 'Comentário ocultado.' })
    unpublished = await seedVisitReview(hiddenAgency, {
      score: 5,
      comment: 'Perfil não publicado.',
    })

    const byInvitation = (review: SeededVisitReview) => [
      review.agencyReviewId,
      review.brokerReviewId,
    ]
    await prisma.review.updateMany({
      where: { id: { in: byInvitation(legacy) } },
      data: { commentVisibility: 'TENANT_ONLY' },
    })
    await prisma.review.updateMany({
      where: { id: { in: byInvitation(removed) } },
      data: { moderationStatus: 'REMOVED', moderatedAt: new Date() },
    })
    await prisma.review.updateMany({
      where: { id: { in: byInvitation(commentHidden) } },
      data: { moderationStatus: 'COMMENT_HIDDEN', moderatedAt: new Date() },
    })
    await prisma.reviewReply.createMany({
      data: [
        {
          tenantId: agency.tenantId,
          reviewId: answered.agencyReviewId,
          authorUserId: agency.owner.id,
          body: 'Obrigado pela visita!',
        },
        {
          tenantId: agency.tenantId,
          reviewId: answered.brokerReviewId,
          authorUserId: agency.broker.id,
          body: 'Foi um prazer!',
        },
        {
          tenantId: agency.tenantId,
          reviewId: clean.agencyReviewId,
          authorUserId: agency.owner.id,
          body: 'Chama no 11 97777-6666',
          contentFlags: ['PHONE'],
          moderationStatus: 'PENDING',
        },
      ],
    })
  }, 120_000)

  afterAll(async () => {
    if (previousIpHeader === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER
    else process.env.TRUSTED_CLIENT_IP_HEADER = previousIpHeader
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('lists only approved public comments of the agency, without the author', async () => {
    const { status, json } = await agencyComments(agency.tenantId, '?pageSize=50')

    expect(status).toBe(200)
    expect(idsOf(json)).toEqual(
      [clean, answered, ...extra].map(({ agencyReviewId }) => agencyReviewId).sort(),
    )
    for (const hidden of [held, silent, legacy, removed, commentHidden])
      expect(idsOf(json)).not.toContain(hidden.agencyReviewId)
    expect(JSON.stringify(json)).not.toContain('Lia Souza')
    const reviewOf = (id: string) => json.items.find((item: { id: string }) => id === item.id)
    expect(reviewOf(answered.agencyReviewId)).toMatchObject({
      reviewerType: 'VISITOR',
      score: 4,
      comment: 'Gostei da visita.',
      edited: false,
      reply: { body: 'Obrigado pela visita!', author: 'AGENCY' },
    })
    expect(reviewOf(clean.agencyReviewId).reply).toBeNull()
  })

  it('pages the comments 5 at a time by default', async () => {
    const { json } = await agencyComments(agency.tenantId)

    expect(json).toMatchObject({ total: 4, page: 1, pageSize: 5 })
  })

  it('shows the broker comments with the answer of the broker', async () => {
    const { status, json } = await brokerComments(agency.broker.id)

    expect(status).toBe(200)
    expect(idsOf(json)).toEqual(
      [clean, answered, ...extra].map(({ brokerReviewId }) => brokerReviewId).sort(),
    )
    const reply = json.items.find(
      (item: { id: string }) => item.id === answered.brokerReviewId,
    ).reply
    expect(reply).toMatchObject({ body: 'Foi um prazer!', author: 'BROKER' })
  })

  it('marks a comment changed by the author as edited', async () => {
    await reviewsContainer.updateInvitationReviewUseCase.execute({
      token: extra[0].token,
      broker: [{ criterion: 'SERVICE', score: 4 }],
      agency: [{ criterion: 'SERVICE', score: 4 }],
      comment: 'Corretor pontual e educado.',
    })

    const { json } = await agencyComments(agency.tenantId, '?pageSize=50')

    expect(
      json.items.find((item: { id: string }) => item.id === extra[0].agencyReviewId),
    ).toMatchObject({
      comment: 'Corretor pontual e educado.',
      edited: true,
    })
  })

  it('leaves held and removed reviews out of the rating but keeps old internal comments in it', async () => {
    const response = await getAgency(
      apiRequest(`/marketplace/agencies/${agency.tenantId}`),
      routeParams({ id: agency.tenantId }),
    )
    const { agency: profile } = await response.json()

    expect(profile.rating.count).toBe(7)
  })

  it('answers 404 for a profile that is not published', async () => {
    expect((await agencyComments(hiddenAgency.tenantId)).status).toBe(404)
    expect((await brokerComments(hiddenAgency.broker.id)).status).toBe(404)
    expect((await brokerComments(agency.otherBroker.id)).status).toBe(404)
  })

  it('a repeated report is accepted without counting again', async () => {
    const ip = randomIp()

    const first = await reportFrom(ip, clean.agencyReviewId, {
      reason: 'OFFENSIVE',
      details: '  ofensivo  ',
    })
    const again = await reportFrom(ip, clean.agencyReviewId)

    expect(first.status).toBe(202)
    expect(again.status).toBe(202)
    const rows = await prisma.reviewReport.findMany({ where: { reviewId: clean.agencyReviewId } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ tenantId: agency.tenantId, details: 'ofensivo' })
    expect(rows[0].reporterKey).not.toContain(ip)
  })

  it('the 6th report in one hour from the same address gets 429', async () => {
    const ip = randomIp()
    const targets = [clean, answered, ...extra].flatMap((review) => [
      review.agencyReviewId,
      review.brokerReviewId,
    ])

    const statuses: number[] = []
    for (const id of targets.slice(0, 5)) statuses.push((await reportFrom(ip, id)).status)
    statuses.push((await reportFrom(ip, targets[0])).status)
    const sixth = await reportFrom(ip, targets[5])

    expect(statuses).toEqual([202, 202, 202, 202, 202, 202])
    expect(sixth.status).toBe(429)
    expect((await sixth.json()).error.code).toBe('REVIEW_REPORT_RATE_LIMITED')
    expect((await reportFrom(randomIp(), targets[5])).status).toBe(202)
  })

  it('a comment that is not public cannot be reported', async () => {
    for (const review of [held, silent, legacy, removed, commentHidden])
      expect((await reportFrom(randomIp(), review.agencyReviewId)).status).toBe(404)
    expect((await reportFrom(randomIp(), 'missing-review')).status).toBe(404)
  })

  it('a comment about a profile that is not published or a broker who left cannot be reported', async () => {
    expect((await reportFrom(randomIp(), unpublished.agencyReviewId)).status).toBe(404)
    expect((await reportFrom(randomIp(), unpublished.brokerReviewId)).status).toBe(404)
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: false } })

    const inactive = await reportFrom(randomIp(), extra[1].brokerReviewId)

    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: true } })
    expect(inactive.status).toBe(404)
    expect((await inactive.json()).error.code).toBe('REVIEW_NOT_FOUND')
    expect(
      await prisma.reviewReport.count({
        where: {
          reviewId: {
            in: [unpublished.agencyReviewId, unpublished.brokerReviewId, extra[1].brokerReviewId],
          },
        },
      }),
    ).toBe(0)
    expect((await reportFrom(randomIp(), extra[1].brokerReviewId)).status).toBe(202)
  })

  it('validates the report body', async () => {
    expect((await reportFrom(randomIp(), clean.agencyReviewId, { reason: 'OTHER' })).status).toBe(
      400,
    )
    expect(
      (
        await reportFrom(randomIp(), clean.agencyReviewId, {
          reason: 'FAKE',
          details: 'x'.repeat(501),
        })
      ).status,
    ).toBe(400)
  })
})
