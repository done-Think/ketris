import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { reviewsContainer } from '@server/reviews/container'
import { ReviewModerationConflictError } from '@server/reviews/domain/errors'
import { moderationPlan } from '@server/reviews/domain/review-moderation'
import { PrismaReviewModerationRepository } from '@server/reviews/infrastructure/prisma-review-moderation.repository'
import { PrismaReviewResponseRepository } from '@server/reviews/infrastructure/prisma-review-response.repository'
import {
  apiRequest,
  removeModerationSeeds,
  routeParams,
  type SeededAgency,
  seedAgency,
  seedModerator,
  seedVisitReview,
} from '@server/reviews/tests/fixtures/review-moderation-db'
import { SesMailer } from '@server/shared/email/ses-mailer'

import { GET as getAgency } from '../../../marketplace/agencies/[id]/route'
import { GET as agencyComments } from '../../../marketplace/agencies/[id]/reviews/route'
import { GET as getDetail } from '../../review-moderation/[reviewId]/route'
import { POST as decide } from '../../review-moderation/[reviewId]/decisions/route'
import { GET as listQueue } from '../../review-moderation/route'
import { GET as getSummary } from '../../review-moderation/summary/route'

type Moderator = Awaited<ReturnType<typeof seedModerator>>

let agency: SeededAgency
let admin: Moderator
let adminAgent: Moderator
let supportAgent: Moderator
const sentEmails = vi.spyOn(SesMailer.prototype, 'send')

function decision(reviewId: string, moderator: Moderator, body: unknown) {
  return decide(
    apiRequest(`/platform/review-moderation/${reviewId}/decisions`, {
      method: 'POST',
      token: moderator.token,
      body,
    }),
    routeParams({ reviewId }),
  )
}

async function queue(moderator: Moderator, status: 'pending' | 'decided') {
  const response = await listQueue(
    apiRequest(`/platform/review-moderation?status=${status}&pageSize=50`, {
      token: moderator.token,
    }),
  )
  return { status: response.status, json: await response.json() }
}

async function agencyRating(tenantId: string) {
  const response = await getAgency(
    apiRequest(`/marketplace/agencies/${tenantId}`),
    routeParams({ id: tenantId }),
  )
  return (await response.json()).agency.rating
}

async function publicCommentIds(tenantId: string): Promise<string[]> {
  const response = await agencyComments(
    apiRequest(`/marketplace/agencies/${tenantId}/reviews?pageSize=50`),
    routeParams({ id: tenantId }),
  )
  return (await response.json()).items.map(({ id }: { id: string }) => id)
}

async function notificationsOf(userId: string, kind: string) {
  return prisma.userNotification.findMany({
    where: { userId, kind: kind as 'REVIEW_RECEIVED' },
  })
}

describe('/api/platform/review-moderation (integration)', () => {
  beforeAll(async () => {
    sentEmails.mockResolvedValue(undefined)
    agency = await seedAgency('Morada Moderada')
    admin = await seedModerator('ADMIN')
    adminAgent = await seedModerator('ADMIN_AGENT')
    supportAgent = await seedModerator('AGENT')
  }, 60_000)

  afterAll(async () => {
    sentEmails.mockRestore()
    await removeModerationSeeds()
    await prisma.$disconnect()
  })

  it('a support AGENT of the platform gets 403 everywhere and a tenant user 401', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })
    const id = review.agencyReviewId

    expect((await queue(supportAgent, 'pending')).status).toBe(403)
    expect(
      (
        await getSummary(
          apiRequest('/platform/review-moderation/summary', { token: supportAgent.token }),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await getDetail(
          apiRequest(`/platform/review-moderation/${id}`, { token: supportAgent.token }),
          routeParams({ reviewId: id }),
        )
      ).status,
    ).toBe(403)
    expect(
      (await decision(id, supportAgent, { action: 'APPROVE', reason: 'NO_VIOLATION' })).status,
    ).toBe(403)
    expect(
      (await listQueue(apiRequest('/platform/review-moderation', { token: agency.owner.token })))
        .status,
    ).toBe(401)
    expect(await prisma.reviewModerationDecision.count({ where: { reviewId: id } })).toBe(0)
  })

  it('shows the held review in the queue, the summary and the detail with the author', async () => {
    const review = await seedVisitReview(agency, {
      score: 2,
      comment: 'Me liga no 11 98888-7777',
    })

    const pending = await queue(adminAgent, 'pending')
    const summary = await getSummary(
      apiRequest('/platform/review-moderation/summary', { token: adminAgent.token }),
    )
    const detail = await getDetail(
      apiRequest(`/platform/review-moderation/${review.agencyReviewId}`, {
        token: adminAgent.token,
      }),
      routeParams({ reviewId: review.agencyReviewId }),
    )

    expect(pending.status).toBe(200)
    const ids = pending.json.items.map(({ reviewId }: { reviewId: string }) => reviewId)
    expect(ids).toContain(review.agencyReviewId)
    expect(ids).not.toContain(review.brokerReviewId)
    const item = pending.json.items.find(
      ({ reviewId }: { reviewId: string }) => reviewId === review.agencyReviewId,
    )
    expect(item).toMatchObject({
      tenantName: 'Morada Moderada',
      subjectType: 'AGENCY',
      subjectName: `Morada Moderada · ${agency.broker.name}`,
      subjects: [
        { reviewId: review.agencyReviewId, subjectType: 'AGENCY', subjectName: 'Morada Moderada' },
        { reviewId: review.brokerReviewId, subjectType: 'BROKER', subjectName: agency.broker.name },
      ],
      score: 2,
      reasons: [{ kind: 'FILTER', flags: ['PHONE'] }],
      moderationStatus: 'PENDING',
    })
    expect(summary.status).toBe(200)
    expect((await summary.json()).pending).toBeGreaterThanOrEqual(2)
    expect(detail.status).toBe(200)
    expect(await detail.json()).toMatchObject({
      reviewId: review.agencyReviewId,
      authorName: 'Lia Souza',
      source: { type: 'VISIT', label: 'Apto 12', status: 'COMPLETED' },
      contentFlags: ['PHONE'],
      allowedActions: ['APPROVE', 'HIDE_COMMENT', 'REMOVE'],
      group: [
        { reviewId: review.agencyReviewId, subjectType: 'AGENCY', reply: null, dispute: null },
        { reviewId: review.brokerReviewId, subjectType: 'BROKER', reply: null, dispute: null },
      ],
    })
    const fromBroker = await getDetail(
      apiRequest(`/platform/review-moderation/${review.brokerReviewId}`, {
        token: adminAgent.token,
      }),
      routeParams({ reviewId: review.brokerReviewId }),
    )
    expect((await fromBroker.json()).reviewId).toBe(review.agencyReviewId)
  })

  it('approving a held visit publishes both reviews at once and warns each one once', async () => {
    const email = `visitante-${randomUUID()}@review.test`
    const review = await seedVisitReview(agency, {
      score: 4,
      comment: 'Me liga no 11 98888-7777',
      email,
    })
    sentEmails.mockClear()

    const agencyDecision = await decision(review.agencyReviewId, admin, {
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
      note: '  número da imobiliária  ',
    })
    const brokerDecision = await decision(review.brokerReviewId, adminAgent, {
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
    })

    expect(agencyDecision.status).toBe(201)
    expect(await agencyDecision.json()).toMatchObject({
      moderationStatus: 'APPROVED',
      decision: { action: 'APPROVE', note: 'número da imobiliária', previousStatus: 'PENDING' },
    })
    expect(brokerDecision.status).toBe(409)
    expect((await brokerDecision.json()).error.code).toBe('REVIEW_NOTHING_TO_MODERATE')
    const stored = await prisma.review.findMany({
      where: { id: { in: [review.agencyReviewId, review.brokerReviewId] } },
    })
    expect(stored.map(({ moderationStatus }) => moderationStatus)).toEqual(['APPROVED', 'APPROVED'])
    expect(
      stored.every(({ moderatedAt, receivedNoticeAt }) => moderatedAt && receivedNoticeAt),
    ).toBe(true)
    const decisions = await prisma.reviewModerationDecision.findMany({
      where: { reviewId: { in: [review.agencyReviewId, review.brokerReviewId] } },
    })
    expect(decisions).toHaveLength(2)
    expect(decisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ reviewId: review.agencyReviewId, moderatorId: admin.id }),
        expect.objectContaining({ reviewId: review.brokerReviewId, moderatorId: admin.id }),
      ]),
    )
    expect(await notificationsOf(agency.owner.id, 'REVIEW_RECEIVED')).toHaveLength(1)
    expect(await notificationsOf(agency.broker.id, 'REVIEW_RECEIVED')).toHaveLength(1)
    expect(await notificationsOf(agency.otherBroker.id, 'REVIEW_RECEIVED')).toHaveLength(0)
    const toVisitor = sentEmails.mock.calls.filter(([input]) => input.to === email)
    expect(toVisitor).toHaveLength(1)
    expect(toVisitor[0][0].subject).toBe('Sua avaliação foi publicada')
    expect(await publicCommentIds(agency.tenantId)).toContain(review.agencyReviewId)
  })

  it('a review held again after the notice is approved without warning the subjects twice', async () => {
    const quiet = await seedAgency('Morada Aviso Único')
    const review = await seedVisitReview(quiet, { score: 4, comment: 'Equipe atenciosa.' })
    expect(await notificationsOf(quiet.owner.id, 'REVIEW_RECEIVED')).toHaveLength(1)
    expect(await notificationsOf(quiet.broker.id, 'REVIEW_RECEIVED')).toHaveLength(1)

    await reviewsContainer.updateInvitationReviewUseCase.execute({
      token: review.token,
      broker: [{ criterion: 'SERVICE', score: 4 }],
      agency: [{ criterion: 'SERVICE', score: 4 }],
      comment: 'Me liga no 11 98888-7777',
    })
    expect(
      (await prisma.review.findUniqueOrThrow({ where: { id: review.agencyReviewId } }))
        .moderationStatus,
    ).toBe('PENDING')
    const approval = await decision(review.agencyReviewId, admin, {
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
    })

    expect(approval.status).toBe(201)
    expect(await notificationsOf(quiet.owner.id, 'REVIEW_RECEIVED')).toHaveLength(1)
    expect(await notificationsOf(quiet.broker.id, 'REVIEW_RECEIVED')).toHaveLength(1)
  })

  it('removing a disputed visit closes every dispute and report of it and warns who asked', async () => {
    const email = `visitante-${randomUUID()}@review.test`
    const review = await seedVisitReview(agency, {
      score: 1,
      comment: 'Atendimento péssimo.',
      email,
    })
    await prisma.reviewDispute.createMany({
      data: [
        {
          tenantId: agency.tenantId,
          reviewId: review.agencyReviewId,
          requestedById: agency.owner.id,
          reason: 'FAKE',
          details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
        },
        {
          tenantId: agency.tenantId,
          reviewId: review.brokerReviewId,
          requestedById: agency.broker.id,
          reason: 'OFFENSIVE',
          details: 'A visitante me ofendeu no comentário.',
        },
      ],
    })
    await prisma.reviewReport.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: review.brokerReviewId,
        reporterKey: randomUUID(),
        reason: 'OFFENSIVE',
      },
    })
    const ids = [review.agencyReviewId, review.brokerReviewId]
    const pendingBefore = await queue(adminAgent, 'pending')
    expect(
      pendingBefore.json.items.find(
        ({ reviewId }: { reviewId: string }) => reviewId === review.agencyReviewId,
      ).reasons,
    ).toEqual([
      { kind: 'DISPUTE', reason: 'OFFENSIVE' },
      { kind: 'DISPUTE', reason: 'FAKE' },
      { kind: 'REPORTS', count: 1, reasons: ['OFFENSIVE'] },
    ])
    sentEmails.mockClear()

    const response = await decision(review.agencyReviewId, admin, {
      action: 'REMOVE',
      reason: 'FAKE',
    })

    expect(response.status).toBe(201)
    expect(
      (await prisma.review.findMany({ where: { id: { in: ids } } })).map(
        ({ moderationStatus }) => moderationStatus,
      ),
    ).toEqual(['REMOVED', 'REMOVED'])
    expect(
      (await prisma.reviewDispute.findMany({ where: { reviewId: { in: ids } } })).map(
        ({ outcome }) => outcome,
      ),
    ).toEqual(['ACCEPTED', 'ACCEPTED'])
    expect(
      await prisma.reviewReport.count({ where: { reviewId: { in: ids }, resolvedAt: null } }),
    ).toBe(0)
    expect(await prisma.reviewModerationDecision.count({ where: { reviewId: { in: ids } } })).toBe(
      2,
    )
    expect(await notificationsOf(agency.owner.id, 'REVIEW_DISPUTE_DECIDED')).toHaveLength(1)
    expect(await notificationsOf(agency.broker.id, 'REVIEW_DISPUTE_DECIDED')).toHaveLength(1)
    expect(sentEmails.mock.calls.filter(([input]) => input.to === email)).toHaveLength(1)
    const decided = await queue(adminAgent, 'decided')
    expect(
      decided.json.items.find(
        ({ reviewId }: { reviewId: string }) => reviewId === review.agencyReviewId,
      ),
    ).toMatchObject({ moderationStatus: 'REMOVED', lastDecision: { action: 'REMOVE' } })
    const pending = await queue(adminAgent, 'pending')
    expect(pending.json.items.map(({ reviewId }: { reviewId: string }) => reviewId)).not.toContain(
      review.agencyReviewId,
    )
  })

  it('two moderators on the same review: the second gets 409', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })

    const responses = await Promise.all([
      decision(review.agencyReviewId, admin, { action: 'APPROVE', reason: 'NO_VIOLATION' }),
      decision(review.agencyReviewId, adminAgent, { action: 'REMOVE', reason: 'PERSONAL_DATA' }),
    ])

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409])
    const conflict = responses.find(({ status }) => status === 409)!
    expect(['REVIEW_MODERATION_CONFLICT', 'REVIEW_NOTHING_TO_MODERATE']).toContain(
      (await conflict.json()).error.code,
    )
    expect(
      await prisma.reviewModerationDecision.count({ where: { reviewId: review.agencyReviewId } }),
    ).toBe(1)
  })

  it('a decision taken on a stale read is refused inside the transaction', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })
    const repository = new PrismaReviewModerationRepository()
    const stale = await repository.findForModeration(review.agencyReviewId)
    await decision(review.agencyReviewId, admin, { action: 'APPROVE', reason: 'NO_VIOLATION' })
    const decidedAt = new Date()

    await expect(
      repository.applyDecision({
        targetId: stale!.primary.id,
        tenantId: stale!.primary.tenantId,
        moderatorId: adminAgent.id,
        action: 'REMOVE',
        reason: 'PERSONAL_DATA',
        note: null,
        changes: moderationPlan(stale!, stale!.primary.id, 'REMOVE', decidedAt).changes,
        decidedAt,
      }),
    ).rejects.toBeInstanceOf(ReviewModerationConflictError)
    expect(
      (await prisma.review.findUniqueOrThrow({ where: { id: review.agencyReviewId } }))
        .moderationStatus,
    ).toBe('APPROVED')
  })

  it('a report that arrives after the read stays pending after the decision', async () => {
    const review = await seedVisitReview(agency, { comment: 'Atendimento ok.' })
    const report = (reporterKey: string) =>
      prisma.reviewReport.create({
        data: {
          tenantId: agency.tenantId,
          reviewId: review.agencyReviewId,
          reporterKey,
          reason: 'OFFENSIVE',
        },
        select: { id: true },
      })
    const read = await report(randomUUID())
    const repository = new PrismaReviewModerationRepository()
    const stale = await repository.findForModeration(review.agencyReviewId)
    const late = await report(randomUUID())
    const decidedAt = new Date()

    await repository.applyDecision({
      targetId: stale!.primary.id,
      tenantId: stale!.primary.tenantId,
      moderatorId: admin.id,
      action: 'KEEP',
      reason: 'NO_VIOLATION',
      note: null,
      changes: moderationPlan(stale!, stale!.primary.id, 'KEEP', decidedAt).changes,
      decidedAt,
    })

    const stored = await prisma.reviewReport.findMany({
      where: { id: { in: [read.id, late.id] } },
      select: { id: true, resolvedAt: true },
    })
    expect(stored.find(({ id }) => id === read.id)?.resolvedAt).toEqual(decidedAt)
    expect(stored.find(({ id }) => id === late.id)?.resolvedAt).toBeNull()
    const pending = await queue(adminAgent, 'pending')
    expect(
      pending.json.items.find(
        ({ reviewId }: { reviewId: string }) => reviewId === review.agencyReviewId,
      )?.reasons,
    ).toEqual([{ kind: 'REPORTS', count: 1, reasons: ['OFFENSIVE'] }])
  })

  it('a dispute created after the read refuses the decision with 409 and stays open', async () => {
    const review = await seedVisitReview(agency, { comment: 'Atendimento ok.' })
    await prisma.reviewReport.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: review.agencyReviewId,
        reporterKey: randomUUID(),
        reason: 'OFFENSIVE',
      },
    })
    const repository = new PrismaReviewModerationRepository()
    const stale = await repository.findForModeration(review.agencyReviewId)
    await new PrismaReviewResponseRepository().createDispute({
      tenantId: agency.tenantId,
      reviewId: review.agencyReviewId,
      requestedById: agency.owner.id,
      reason: 'FAKE',
      details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
    })
    const decidedAt = new Date()

    await expect(
      repository.applyDecision({
        targetId: stale!.primary.id,
        tenantId: stale!.primary.tenantId,
        moderatorId: admin.id,
        action: 'KEEP',
        reason: 'NO_VIOLATION',
        note: null,
        changes: moderationPlan(stale!, stale!.primary.id, 'KEEP', decidedAt).changes,
        decidedAt,
      }),
    ).rejects.toBeInstanceOf(ReviewModerationConflictError)
    expect(
      await prisma.reviewDispute.findFirstOrThrow({
        where: { reviewId: review.agencyReviewId },
        select: { decidedAt: true, outcome: true },
      }),
    ).toEqual({ decidedAt: null, outcome: null })
    expect(
      await prisma.reviewReport.count({
        where: { reviewId: review.agencyReviewId, resolvedAt: null },
      }),
    ).toBe(1)
  })

  it('a change on any review of the visit refuses the whole decision and saves nothing', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })
    const ids = [review.agencyReviewId, review.brokerReviewId]
    const repository = new PrismaReviewModerationRepository()
    const stale = await repository.findForModeration(review.agencyReviewId)
    await prisma.review.update({
      where: { id: review.brokerReviewId },
      data: { moderationStatus: 'REMOVED' },
    })
    const decidedAt = new Date()

    await expect(
      repository.applyDecision({
        targetId: stale!.primary.id,
        tenantId: stale!.primary.tenantId,
        moderatorId: admin.id,
        action: 'APPROVE',
        reason: 'NO_VIOLATION',
        note: null,
        changes: moderationPlan(stale!, stale!.primary.id, 'APPROVE', decidedAt).changes,
        decidedAt,
      }),
    ).rejects.toBeInstanceOf(ReviewModerationConflictError)
    const stored = await prisma.review.findMany({ where: { id: { in: ids } } })
    expect(stored.find(({ id }) => id === review.agencyReviewId)).toMatchObject({
      moderationStatus: 'PENDING',
      moderatedAt: null,
      receivedNoticeAt: null,
    })
    expect(await prisma.reviewModerationDecision.count({ where: { reviewId: { in: ids } } })).toBe(
      0,
    )
  })

  it('answers 404 for the detail and the decision of a review hidden from its visit', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })
    await prisma.review.updateMany({
      where: { id: { in: [review.agencyReviewId, review.brokerReviewId] } },
      data: { status: 'HIDDEN' },
    })

    const detail = await getDetail(
      apiRequest(`/platform/review-moderation/${review.agencyReviewId}`, { token: admin.token }),
      routeParams({ reviewId: review.agencyReviewId }),
    )
    const response = await decision(review.agencyReviewId, admin, {
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
    })
    const pending = await queue(admin, 'pending')

    expect(detail.status).toBe(404)
    expect(response.status).toBe(404)
    expect(pending.json.items.map(({ reviewId }: { reviewId: string }) => reviewId)).not.toContain(
      review.agencyReviewId,
    )
    expect(
      (await prisma.review.findUniqueOrThrow({ where: { id: review.agencyReviewId } }))
        .moderationStatus,
    ).toBe('PENDING')
  })

  it('a held reply leaves the queue once the comment is hidden and the hide drops it', async () => {
    const review = await seedVisitReview(agency, { comment: 'Atendimento demorado.' })
    await prisma.reviewDispute.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: review.agencyReviewId,
        requestedById: agency.owner.id,
        reason: 'OFF_TOPIC',
        details: 'O comentário fala de outra imobiliária.',
      },
    })
    await prisma.reviewReply.create({
      data: {
        tenantId: agency.tenantId,
        reviewId: review.brokerReviewId,
        authorUserId: agency.broker.id,
        body: 'Me chama no 11 97777-6666',
        contentFlags: ['PHONE'],
        moderationStatus: 'PENDING',
      },
    })
    const reasonsOf = async () =>
      (await queue(admin, 'pending')).json.items.find(
        ({ reviewId }: { reviewId: string }) => reviewId === review.agencyReviewId,
      )?.reasons

    expect(await reasonsOf()).toEqual([
      { kind: 'REPLY_FILTER', flags: ['PHONE'] },
      { kind: 'DISPUTE', reason: 'OFF_TOPIC' },
    ])

    const hide = await decision(review.agencyReviewId, admin, {
      action: 'HIDE_COMMENT',
      reason: 'OFF_TOPIC',
    })

    expect(hide.status).toBe(201)
    expect(
      await prisma.reviewReply.findFirstOrThrow({ where: { reviewId: review.brokerReviewId } }),
    ).toMatchObject({ moderationStatus: 'REMOVED' })
    expect(await reasonsOf()).toBeUndefined()

    await prisma.reviewReply.update({
      where: { reviewId_tenantId: { reviewId: review.brokerReviewId, tenantId: agency.tenantId } },
      data: { moderationStatus: 'PENDING' },
    })
    expect(await reasonsOf()).toBeUndefined()
    const detail = await getDetail(
      apiRequest(`/platform/review-moderation/${review.agencyReviewId}`, { token: admin.token }),
      routeParams({ reviewId: review.agencyReviewId }),
    )
    const body = await detail.json()
    expect(body.allowedActions).toEqual([])
    expect(body.group[1]).toMatchObject({
      reviewId: review.brokerReviewId,
      moderationStatus: 'COMMENT_HIDDEN',
      reply: { moderationStatus: 'PENDING' },
      allowedActions: [],
    })
    const approveReply = await decision(review.brokerReviewId, admin, {
      action: 'APPROVE_REPLY',
      reason: 'NO_VIOLATION',
    })
    expect(approveReply.status).toBe(409)
  })

  it('removing one of 3 reviews hides the rating and restoring the visit does not bring it back', async () => {
    const small = await seedAgency('Morada Três Notas')
    const reviews = [
      await seedVisitReview(small, { score: 5, comment: 'Ótimo.' }),
      await seedVisitReview(small, { score: 5 }),
      await seedVisitReview(small, { score: 1, comment: 'Atendimento ruim.' }),
    ]
    const target = reviews[2]
    await prisma.reviewReport.create({
      data: {
        tenantId: small.tenantId,
        reviewId: target.agencyReviewId,
        reporterKey: randomUUID(),
        reason: 'OFFENSIVE',
      },
    })
    expect(await agencyRating(small.tenantId)).toMatchObject({ count: 3 })

    const removal = await decision(target.agencyReviewId, admin, {
      action: 'REMOVE',
      reason: 'OFFENSIVE',
    })
    expect(removal.status).toBe(201)
    expect(await agencyRating(small.tenantId)).toBeNull()

    await reviewsContainer.cancelVisitReviewInvitationUseCase.execute({
      tenantId: small.tenantId,
      visitId: target.request.visitId,
      actorUserId: small.owner.id,
    })
    await reviewsContainer.issueVisitReviewInvitationUseCase.execute(target.request)

    const restored = await prisma.review.findUniqueOrThrow({
      where: { id: target.agencyReviewId },
    })
    expect(restored).toMatchObject({ status: 'PUBLISHED', moderationStatus: 'REMOVED' })
    expect(await agencyRating(small.tenantId)).toBeNull()
    expect(await publicCommentIds(small.tenantId)).not.toContain(target.agencyReviewId)
  })

  it('refuses an action the review does not allow, a reason that does not fit and a missing review', async () => {
    const review = await seedVisitReview(agency, { comment: 'Me liga no 11 98888-7777' })

    const keep = await decision(review.agencyReviewId, admin, {
      action: 'KEEP',
      reason: 'NO_VIOLATION',
    })
    const mismatch = await decision(review.agencyReviewId, admin, {
      action: 'APPROVE',
      reason: 'FAKE',
    })
    const missing = await decision('missing-review', admin, {
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
    })

    expect(keep.status).toBe(409)
    expect((await keep.json()).error.code).toBe('REVIEW_NOTHING_TO_MODERATE')
    expect(mismatch.status).toBe(400)
    expect(missing.status).toBe(404)
  })
})
