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

import { POST } from '../../../[id]/dispute/route'

let agency: SeededAgency
let otherAgency: SeededAgency

const request = {
  reason: 'FAKE',
  details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
}

function dispute(id: string, token: string, body: unknown = request) {
  return POST(
    apiRequest(`/reviews/${id}/dispute`, { method: 'POST', token, body }),
    routeParams({ id }),
  )
}

describe('POST /api/reviews/{id}/dispute (integration)', () => {
  beforeAll(async () => {
    agency = await seedAgency('Morada Contestação')
    otherAgency = await seedAgency('Outra Contestação')
  }, 60_000)

  afterAll(async () => {
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('the OWNER asks once and the request goes to the moderation', async () => {
    const review = await seedVisitReview(agency, { score: 1 })

    const created = await dispute(review.agencyReviewId, agency.owner.token)
    const again = await dispute(review.agencyReviewId, agency.owner.token)

    expect(created.status).toBe(201)
    expect((await created.json()).dispute).toMatchObject({
      reason: 'FAKE',
      details: request.details,
      outcome: null,
      decidedAt: null,
    })
    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('REVIEW_DISPUTE_EXISTS')
    expect(await prisma.reviewDispute.count({ where: { reviewId: review.agencyReviewId } })).toBe(1)
  })

  it('the broker and the OWNER may contest a broker review', async () => {
    const own = await seedVisitReview(agency, { score: 1 })
    const managed = await seedVisitReview(agency, { score: 1 })

    expect((await dispute(own.brokerReviewId, agency.broker.token)).status).toBe(201)
    expect((await dispute(managed.brokerReviewId, agency.owner.token)).status).toBe(201)
  })

  it.each(['otherBroker', 'renter', 'landlord'] as const)(
    'the %s of the same agency gets 403',
    async (role) => {
      const review = await seedVisitReview(agency, { score: 1 })

      expect((await dispute(review.agencyReviewId, agency[role].token)).status).toBe(403)
      expect((await dispute(review.brokerReviewId, agency[role].token)).status).toBe(403)
    },
  )

  it('a broker cannot contest the agency review', async () => {
    const review = await seedVisitReview(agency, { score: 1 })

    expect((await dispute(review.agencyReviewId, agency.broker.token)).status).toBe(403)
  })

  it('another agency and a held review get 404', async () => {
    const review = await seedVisitReview(agency, { score: 1 })
    const held = await seedVisitReview(agency, { score: 1, comment: 'lia@exemplo.com' })

    expect((await dispute(review.agencyReviewId, otherAgency.owner.token)).status).toBe(404)
    expect((await dispute(held.agencyReviewId, agency.owner.token)).status).toBe(404)
  })

  it('validates the reason and the details', async () => {
    const review = await seedVisitReview(agency, { score: 1 })

    expect(
      (await dispute(review.agencyReviewId, agency.owner.token, { ...request, details: 'curto' }))
        .status,
    ).toBe(400)
    expect(
      (await dispute(review.agencyReviewId, agency.owner.token, { ...request, reason: 'OTHER' }))
        .status,
    ).toBe(400)
  })
})
