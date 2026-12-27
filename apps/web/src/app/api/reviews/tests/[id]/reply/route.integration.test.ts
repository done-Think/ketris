import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import {
  apiRequest,
  removeModerationSeeds,
  routeParams,
  type SeededAgency,
  seedAgency,
  seedVisitReview,
} from '@server/reviews/tests/fixtures/review-moderation-db'

import { PATCH, POST } from '../../../[id]/reply/route'

let agency: SeededAgency
let otherAgency: SeededAgency

function reply(
  handler: typeof POST,
  id: string,
  token: string,
  body: unknown = { body: 'Obrigado!' },
) {
  const method = handler === POST ? 'POST' : 'PATCH'
  return handler(apiRequest(`/reviews/${id}/reply`, { method, token, body }), routeParams({ id }))
}

async function errorCode(response: Response) {
  return (await response.json()).error.code
}

describe('/api/reviews/{id}/reply (integration)', () => {
  beforeAll(async () => {
    agency = await seedAgency('Morada Resposta')
    otherAgency = await seedAgency('Outra Resposta')
  }, 60_000)

  afterAll(async () => {
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('the OWNER answers once, edits the answer and the filter holds a phone number', async () => {
    const review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })

    const created = await reply(POST, review.agencyReviewId, agency.owner.token)
    const again = await reply(POST, review.agencyReviewId, agency.owner.token)
    const edited = await reply(PATCH, review.agencyReviewId, agency.owner.token, {
      body: 'Me chama no 11 98888-7777',
    })

    expect(created.status).toBe(201)
    expect((await created.json()).reply).toMatchObject({
      body: 'Obrigado!',
      moderationStatus: 'APPROVED',
    })
    expect(again.status).toBe(409)
    expect(await errorCode(again)).toBe('REVIEW_REPLY_EXISTS')
    expect(edited.status).toBe(200)
    expect((await edited.json()).reply).toMatchObject({ moderationStatus: 'PENDING' })
    const stored = await prisma.reviewReply.findUniqueOrThrow({
      where: { reviewId_tenantId: { reviewId: review.agencyReviewId, tenantId: agency.tenantId } },
    })
    expect(stored).toMatchObject({
      authorUserId: agency.owner.id,
      updatedById: agency.owner.id,
      contentFlags: ['PHONE'],
    })
  })

  it('the broker answers the own review, the OWNER cannot while the broker is active', async () => {
    const review = await seedVisitReview(agency, { comment: 'Corretor pontual.' })

    const byOwner = await reply(POST, review.brokerReviewId, agency.owner.token)
    const byBroker = await reply(POST, review.brokerReviewId, agency.broker.token)

    expect(byOwner.status).toBe(403)
    expect(byBroker.status).toBe(201)
  })

  it('the OWNER answers for a broker who left the agency', async () => {
    const review = await seedVisitReview(agency, { comment: 'Corretor pontual.' })
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: false } })

    const response = await reply(POST, review.brokerReviewId, agency.owner.token)
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: true } })

    expect(response.status).toBe(201)
  })

  it('only the author edits the answer: the OWNER and the broker answer 403 on each other answer', async () => {
    const byOwner = await seedVisitReview(agency, { comment: 'Corretor pontual.' })
    const byBroker = await seedVisitReview(agency, { comment: 'Corretor atencioso.' })
    await reply(POST, byBroker.brokerReviewId, agency.broker.token)
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: false } })
    await reply(POST, byOwner.brokerReviewId, agency.owner.token)
    const ownerEdit = await reply(PATCH, byBroker.brokerReviewId, agency.owner.token, {
      body: 'Editado pelo gestor',
    })
    await prisma.user.update({ where: { id: agency.broker.id }, data: { active: true } })
    const brokerEdit = await reply(PATCH, byOwner.brokerReviewId, agency.broker.token, {
      body: 'Editado pelo corretor',
    })

    expect(ownerEdit.status).toBe(403)
    expect(await errorCode(ownerEdit)).toBe('FORBIDDEN')
    expect(brokerEdit.status).toBe(403)
    expect(await errorCode(brokerEdit)).toBe('FORBIDDEN')
    const stored = await prisma.reviewReply.findMany({
      where: { reviewId: { in: [byOwner.brokerReviewId, byBroker.brokerReviewId] } },
      select: { body: true },
    })
    expect(stored.map((item) => item.body)).toEqual(['Obrigado!', 'Obrigado!'])
  })

  it.each(['otherBroker', 'renter', 'landlord'] as const)(
    'the %s of the same agency gets 403',
    async (role) => {
      const review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })

      expect((await reply(POST, review.agencyReviewId, agency[role].token)).status).toBe(403)
      expect((await reply(POST, review.brokerReviewId, agency[role].token)).status).toBe(403)
    },
  )

  it('another agency gets the same 404 as a review that does not exist', async () => {
    const review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })

    const foreign = await reply(POST, review.agencyReviewId, otherAgency.owner.token)
    const missing = await reply(POST, 'missing-review', agency.owner.token)

    expect(foreign.status).toBe(404)
    expect(missing.status).toBe(404)
    expect(await errorCode(foreign)).toBe(await errorCode(missing))
  })

  it('a held review is invisible and a review without comment cannot be answered', async () => {
    const held = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })
    const silent = await seedVisitReview(agency)

    const onHeld = await reply(POST, held.agencyReviewId, agency.owner.token)
    const onSilent = await reply(POST, silent.agencyReviewId, agency.owner.token)

    expect(onHeld.status).toBe(404)
    expect(onSilent.status).toBe(409)
    expect(await errorCode(onSilent)).toBe('REVIEW_REPLY_NOT_ALLOWED')
  })

  it('the answer can be edited until the end of the 7th day only', async () => {
    const review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })
    await reply(POST, review.agencyReviewId, agency.owner.token)
    await prisma.reviewReply.updateMany({
      where: { reviewId: review.agencyReviewId },
      data: { createdAt: new Date(Date.now() - 8 * 24 * 60 * 60_000) },
    })

    const late = await reply(PATCH, review.agencyReviewId, agency.owner.token, { body: 'Novo' })
    const missing = await reply(
      PATCH,
      (await seedVisitReview(agency, { comment: 'Ok' })).agencyReviewId,
      agency.owner.token,
    )

    expect(late.status).toBe(409)
    expect(await errorCode(late)).toBe('REVIEW_REPLY_EDIT_WINDOW_CLOSED')
    expect(missing.status).toBe(404)
    expect(await errorCode(missing)).toBe('REVIEW_REPLY_NOT_FOUND')
  })

  it('validates the body and asks for login', async () => {
    const review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })

    expect(
      (await reply(POST, review.agencyReviewId, agency.owner.token, { body: '   ' })).status,
    ).toBe(400)
    expect(
      (await reply(POST, review.agencyReviewId, agency.owner.token, { body: 'x'.repeat(1001) }))
        .status,
    ).toBe(400)
    expect(
      (await reply(POST, review.agencyReviewId, agency.owner.token, { body: 'Ok', extra: 1 }))
        .status,
    ).toBe(400)
    expect(
      (
        await POST(
          apiRequest(`/reviews/${review.agencyReviewId}/reply`, {
            method: 'POST',
            body: { body: 'Ok' },
          }),
          routeParams({ id: review.agencyReviewId }),
        )
      ).status,
    ).toBe(401)
  })
})
