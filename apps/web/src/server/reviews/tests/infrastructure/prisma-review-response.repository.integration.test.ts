import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import {
  ReviewDisputeExistsError,
  ReviewNotFoundError,
  ReviewReplyExistsError,
} from '../../domain/errors'
import { PrismaReviewResponseRepository } from '../../infrastructure/prisma-review-response.repository'
import {
  removeModerationSeeds,
  type SeededAgency,
  type SeededVisitReview,
  seedAgency,
  seedVisitReview,
} from '../fixtures/review-moderation-db'

const repository = new PrismaReviewResponseRepository()
let agency: SeededAgency
let otherAgency: SeededAgency
let review: SeededVisitReview

const page = { filter: 'all' as const, page: 1, pageSize: 50 }

describe('PrismaReviewResponseRepository (integration)', () => {
  beforeAll(async () => {
    agency = await seedAgency('Morada Repositório')
    otherAgency = await seedAgency('Outra Repositório')
    review = await seedVisitReview(agency, { comment: 'Equipe atenciosa.' })
    await seedVisitReview(otherAgency, { comment: 'Outra equipe.' })
  }, 60_000)

  afterAll(async () => {
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('finds a review only inside its own tenant', async () => {
    expect(await repository.findReceived(agency.tenantId, review.agencyReviewId)).toMatchObject({
      id: review.agencyReviewId,
      subjectActive: true,
    })
    expect(await repository.findReceived(otherAgency.tenantId, review.agencyReviewId)).toBeNull()
  })

  it('lists only the reviews of the tenant and of the broker asked for', async () => {
    const agencyPage = await repository.listReceived({
      tenantId: agency.tenantId,
      subjectTypes: ['AGENCY'],
      subjectBrokerId: null,
      ...page,
    })
    const wholeAgencyPage = await repository.listReceived({
      tenantId: agency.tenantId,
      subjectTypes: ['AGENCY', 'BROKER'],
      subjectBrokerId: null,
      ...page,
    })
    const otherBrokerPage = await repository.listReceived({
      tenantId: agency.tenantId,
      subjectTypes: ['BROKER'],
      subjectBrokerId: agency.otherBroker.id,
      ...page,
    })
    const otherTenantPage = await repository.listReceived({
      tenantId: otherAgency.tenantId,
      subjectTypes: ['AGENCY', 'BROKER'],
      subjectBrokerId: null,
      ...page,
    })

    expect(agencyPage.items.map(({ id }) => id)).toEqual([review.agencyReviewId])
    expect(agencyPage.items[0].subjectName).toBe(agency.name)
    expect(wholeAgencyPage.items.map(({ id }) => id).sort()).toEqual(
      [review.agencyReviewId, review.brokerReviewId].sort(),
    )
    expect(wholeAgencyPage.items.find(({ id }) => id === review.brokerReviewId)?.subjectName).toBe(
      agency.broker.name,
    )
    expect(otherBrokerPage.total).toBe(0)
    expect(otherTenantPage.items.map(({ id }) => id)).not.toContain(review.brokerReviewId)
  })

  it('keeps one reply and one dispute per review even when the check is skipped', async () => {
    const reply = {
      tenantId: agency.tenantId,
      reviewId: review.agencyReviewId,
      authorUserId: agency.owner.id,
      body: 'Obrigado!',
      contentFlags: [],
      moderationStatus: 'APPROVED' as const,
    }
    const dispute = {
      tenantId: agency.tenantId,
      reviewId: review.agencyReviewId,
      requestedById: agency.owner.id,
      reason: 'FAKE' as const,
      details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
    }

    await repository.createReply(reply)
    await repository.createDispute(dispute)

    await expect(repository.createReply(reply)).rejects.toBeInstanceOf(ReviewReplyExistsError)
    await expect(repository.createDispute(dispute)).rejects.toBeInstanceOf(ReviewDisputeExistsError)
  })

  it('refuses a dispute once the moderation removed the review and keeps nothing', async () => {
    const removed = await seedVisitReview(agency, { comment: 'Atendimento ok.' })
    await prisma.review.update({
      where: { id: removed.agencyReviewId },
      data: { moderationStatus: 'REMOVED' },
    })

    await expect(
      repository.createDispute({
        tenantId: agency.tenantId,
        reviewId: removed.agencyReviewId,
        requestedById: agency.owner.id,
        reason: 'FAKE',
        details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
      }),
    ).rejects.toBeInstanceOf(ReviewNotFoundError)
    expect(await prisma.reviewDispute.count({ where: { reviewId: removed.agencyReviewId } })).toBe(
      0,
    )
  })

  it('a dispute touches the review so that a decision on the old read is refused', async () => {
    const disputed = await seedVisitReview(agency, { comment: 'Atendimento ok.' })
    const before = await prisma.review.findUniqueOrThrow({
      where: { id: disputed.agencyReviewId },
      select: { updatedAt: true },
    })

    await repository.createDispute({
      tenantId: agency.tenantId,
      reviewId: disputed.agencyReviewId,
      requestedById: agency.owner.id,
      reason: 'FAKE',
      details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
    })

    const after = await prisma.review.findUniqueOrThrow({
      where: { id: disputed.agencyReviewId },
      select: { updatedAt: true },
    })
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime())
  })

  it('refuses a dispute on a review of another tenant', async () => {
    await expect(
      repository.createDispute({
        tenantId: otherAgency.tenantId,
        reviewId: review.brokerReviewId,
        requestedById: otherAgency.owner.id,
        reason: 'FAKE',
        details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
      }),
    ).rejects.toBeInstanceOf(ReviewNotFoundError)
  })

  it('refuses a reply written into another tenant', async () => {
    await expect(
      repository.createReply({
        tenantId: otherAgency.tenantId,
        reviewId: review.brokerReviewId,
        authorUserId: otherAgency.owner.id,
        body: 'Invasão',
        contentFlags: [],
        moderationStatus: 'APPROVED',
      }),
    ).rejects.toThrow()
    expect(await prisma.reviewReply.count({ where: { reviewId: review.brokerReviewId } })).toBe(0)
  })
})
