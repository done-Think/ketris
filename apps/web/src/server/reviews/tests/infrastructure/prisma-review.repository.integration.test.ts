import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { InMemoryRateLimitStore } from '@server/security/rate-limit'

import { CreateReviewUseCase } from '../../application/use-cases/create-review.use-case'
import { ReviewAlreadyExistsError, ReviewLockedByModerationError } from '../../domain/errors'
import { PrismaReviewRepository } from '../../infrastructure/prisma-review.repository'
import { RateLimitReviewAttemptLimiter } from '../../infrastructure/rate-limit-review-attempt-limiter'
import type { NewReview, ReviewActor, ReviewChanges } from '../../types/review-application'
import type { ReviewModerationChange } from '../../types/review-moderation'
import { createModerationNotifier } from '../fixtures/review'

const repository = new PrismaReviewRepository()
const slug = 'review-repository-' + randomUUID()
const tenantIds: string[] = []
const ids = {
  agency: '',
  otherAgency: '',
  renterTenant: '',
  owner: '',
  property: '',
  provider: '',
  otherProvider: '',
}

async function createTenant(suffix: string) {
  const tenant = await prisma.tenant.create({
    data: { name: `Avaliações ${suffix}`, slug: `${slug}-${suffix}` },
  })
  tenantIds.push(tenant.id)
  return tenant.id
}

async function createUser(tenantId: string, role: 'OWNER' | 'AGENT' | 'RENTER' = 'OWNER') {
  const user = await prisma.user.create({
    data: {
      tenantId,
      name: `Pessoa ${role}`,
      email: `${slug}-${randomUUID()}@example.test`,
      passwordHash: 'x',
      role,
    },
  })
  return user.id
}

async function createTicket(tenantId = ids.agency, propertyId = ids.property) {
  const ticket = await prisma.maintenanceTicket.create({
    data: {
      tenantId,
      propertyId,
      category: 'OTHER',
      status: 'RESOLVED',
      title: 'Chamado',
      description: 'Descrição',
      openedByName: 'Gestão',
      resolvedAt: new Date(),
    },
  })
  return ticket.id
}

async function newReview(overrides: Partial<NewReview> = {}): Promise<NewReview> {
  return {
    tenantId: ids.agency,
    authorUserId: await createUser(ids.agency),
    authorRole: 'OWNER',
    subject: { type: 'MAINTENANCE_PROVIDER', id: ids.provider },
    source: { type: 'MAINTENANCE_TICKET', id: await createTicket() },
    reviewerType: null,
    contractPeriod: null,
    scores: [
      { criterion: 'QUALITY', score: 5 },
      { criterion: 'DEADLINE', score: 4 },
      { criterion: 'PRICE', score: 3 },
    ],
    comment: null,
    moderation: {
      commentVisibility: 'TENANT_ONLY',
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: null,
    },
    ...overrides,
  }
}

const unflagged: ReviewModerationChange = {
  contentFlags: [],
  moderationStatus: 'APPROVED',
  receivedNoticeAt: null,
}

describe('PrismaReviewRepository', () => {
  beforeAll(async () => {
    ids.agency = await createTenant('agency')
    ids.otherAgency = await createTenant('other')
    ids.renterTenant = await createTenant('renters')
    ids.owner = await createUser(ids.agency)
    const property = await prisma.property.create({
      data: {
        tenantId: ids.agency,
        responsibleId: ids.owner,
        title: 'Imóvel',
        purpose: 'RENT',
        type: 'HOUSE',
        price: 1,
      },
    })
    ids.property = property.id
    const provider = await prisma.maintenanceProvider.create({
      data: { tenantId: ids.agency, name: 'Hidro Fácil', fingerprint: `${slug}-provider` },
    })
    ids.provider = provider.id
    const otherProvider = await prisma.maintenanceProvider.create({
      data: { tenantId: ids.agency, name: 'Pinta Bem', fingerprint: `${slug}-other-provider` },
    })
    ids.otherProvider = otherProvider.id
  }, 60_000)

  afterAll(async () => {
    for (const tenantId of tenantIds) await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('grava a avaliação com as notas e o histórico de criação', async () => {
    const input = await newReview({ comment: 'Resolveu rápido.' })

    const review = await repository.create(input)

    expect(review).toMatchObject({
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      authorRole: 'OWNER',
      subject: input.subject,
      source: input.source,
      status: 'PUBLISHED',
      comment: 'Resolveu rápido.',
    })
    expect(review.scores).toEqual(expect.arrayContaining(input.scores))
    const audit = await prisma.reviewAuditEvent.findMany({ where: { reviewId: review.id } })
    expect(audit).toMatchObject([{ action: 'CREATED', actorUserId: input.authorUserId }])
  })

  it('grava só uma de duas avaliações iguais enviadas ao mesmo tempo', async () => {
    const input = await newReview()

    const results = await Promise.allSettled([repository.create(input), repository.create(input)])

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected')
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(
      ReviewAlreadyExistsError,
    )
    expect(
      await prisma.review.count({ where: { sourceMaintenanceTicketId: input.source.id } }),
    ).toBe(1)
  })

  it('grava a avaliação do inquilino do tenant de sistema no tenant do chamado', async () => {
    const renter: ReviewActor = {
      userId: await createUser(ids.renterTenant, 'RENTER'),
      role: 'RENTER',
      tenantId: ids.renterTenant,
    }
    const ticketId = await createTicket()
    const useCase = new CreateReviewUseCase(
      repository,
      [
        {
          type: 'MAINTENANCE_TICKET',
          findParticipation: async () => ({
            tenantId: ids.agency,
            subject: { type: 'MAINTENANCE_PROVIDER', id: ids.provider },
            criteria: ['SERVICE', 'RESOLUTION'],
            completedAt: new Date(Date.now() - 60_000),
          }),
        },
      ],
      new RateLimitReviewAttemptLimiter(new InMemoryRateLimitStore()),
      createModerationNotifier(),
    )

    const review = await useCase.execute({
      actor: renter,
      source: { type: 'MAINTENANCE_TICKET', id: ticketId },
      scores: [
        { criterion: 'SERVICE', score: 5 },
        { criterion: 'RESOLUTION', score: 4 },
      ],
    })

    const stored = await prisma.review.findUniqueOrThrow({ where: { id: review.id } })
    expect(stored).toMatchObject({
      tenantId: ids.agency,
      authorUserId: renter.userId,
      authorRole: 'RENTER',
    })
  })

  it('só devolve para edição a avaliação não removida do próprio autor, no tenant dele', async () => {
    const input = await newReview()
    const review = await repository.create(input)
    const query = { reviewId: review.id, authorUserId: input.authorUserId, tenantId: ids.agency }

    await expect(repository.findAuthored(query)).resolves.toMatchObject({ id: review.id })
    await expect(repository.findAuthored({ ...query, tenantId: null })).resolves.toMatchObject({
      id: review.id,
    })
    await expect(repository.findAuthored({ ...query, authorUserId: ids.owner })).resolves.toBeNull()
    await expect(
      repository.findAuthored({ ...query, tenantId: ids.otherAgency }),
    ).resolves.toBeNull()

    await prisma.review.update({
      where: { id: review.id },
      data: { deletedAt: new Date(), deletedById: ids.owner },
    })
    await expect(repository.findAuthored(query)).resolves.toBeNull()
  })

  it('acha a avaliação do autor pela origem, inclusive a removida, só no tenant dele', async () => {
    const input = await newReview()
    const review = await repository.create(input)
    const query = {
      source: input.source,
      subjectType: 'MAINTENANCE_PROVIDER' as const,
      authorUserId: input.authorUserId,
      tenantId: ids.agency,
      contractPeriod: null,
    }

    await expect(repository.findAuthoredBySource(query)).resolves.toMatchObject({
      record: { id: review.id, source: input.source },
      removed: false,
    })
    await expect(
      repository.findAuthoredBySource({ ...query, tenantId: null }),
    ).resolves.toMatchObject({ record: { id: review.id } })
    for (const other of [
      { authorUserId: ids.owner },
      { tenantId: ids.otherAgency },
      { subjectType: 'BROKER' as const },
      { source: { type: 'MAINTENANCE_TICKET' as const, id: await createTicket() } },
    ])
      await expect(repository.findAuthoredBySource({ ...query, ...other })).resolves.toBeNull()

    await prisma.review.update({
      where: { id: review.id },
      data: { deletedAt: new Date(), deletedById: ids.owner },
    })
    await expect(repository.findAuthoredBySource(query)).resolves.toMatchObject({
      record: { id: review.id },
      removed: true,
    })
  })

  it('edita notas e comentário com quem editou e o histórico, sem sair do tenant', async () => {
    const input = await newReview()
    const review = await repository.create(input)
    const changes = {
      id: review.id,
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      scores: [
        { criterion: 'QUALITY' as const, score: 2 },
        { criterion: 'DEADLINE' as const, score: 4 },
        { criterion: 'PRICE' as const, score: 3 },
      ],
      comment: 'Voltou a pingar.',
      changedFields: ['scores' as const, 'comment' as const],
      moderation: unflagged,
    }

    await expect(repository.update({ ...changes, tenantId: ids.otherAgency })).resolves.toBeNull()
    const updated = await repository.update(changes)

    expect(updated?.comment).toBe('Voltou a pingar.')
    expect(updated?.scores).toEqual(expect.arrayContaining(changes.scores))
    const stored = await prisma.review.findUniqueOrThrow({ where: { id: review.id } })
    expect(stored.updatedById).toBe(input.authorUserId)
    const audit = await prisma.reviewAuditEvent.findMany({
      where: { reviewId: review.id, action: 'UPDATED' },
    })
    expect(audit).toMatchObject([{ changedFields: ['scores', 'comment'] }])
  })

  it('mantém oculta e com o mesmo comentário a avaliação editada só nas notas', async () => {
    const input = await newReview({ comment: 'Bom serviço.' })
    const review = await repository.create(input)
    await prisma.review.update({ where: { id: review.id }, data: { status: 'HIDDEN' } })

    const updated = await repository.update({
      id: review.id,
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      scores: [
        { criterion: 'QUALITY', score: 1 },
        { criterion: 'DEADLINE', score: 1 },
        { criterion: 'PRICE', score: 1 },
      ],
      comment: 'Bom serviço.',
      changedFields: ['scores'],
      moderation: unflagged,
    })

    expect(updated).toMatchObject({ status: 'HIDDEN', comment: 'Bom serviço.' })
    expect(updated?.scores.map(({ score }) => score)).toEqual([1, 1, 1])
  })

  it('aceita duas edições ao mesmo tempo e registra as duas no histórico', async () => {
    const input = await newReview()
    const review = await repository.create(input)
    const edit = (score: number, comment: string): ReviewChanges => ({
      id: review.id,
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      scores: input.scores.map(({ criterion }) => ({ criterion, score })),
      comment,
      changedFields: ['scores', 'comment'],
      moderation: unflagged,
    })

    const results = await Promise.all([
      repository.update(edit(2, 'Aba um')),
      repository.update(edit(3, 'Aba dois')),
    ])

    expect(results.every((result) => result !== null)).toBe(true)
    expect(
      await prisma.reviewAuditEvent.count({ where: { reviewId: review.id, action: 'UPDATED' } }),
    ).toBe(2)
    const stored = await repository.findAuthored({
      reviewId: review.id,
      authorUserId: input.authorUserId,
      tenantId: ids.agency,
    })
    const scores = new Set(stored?.scores.map(({ score }) => score))
    expect(scores.size).toBe(1)
    expect(stored?.comment === 'Aba um' ? [2] : [3]).toEqual([...scores])
  })

  it('answers 409 when the moderation decides between the read and the edit, and keeps the review', async () => {
    const input = await newReview({ comment: 'Antes.' })
    const review = await repository.create(input)
    const edit: ReviewChanges = {
      id: review.id,
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      scores: input.scores,
      comment: 'Depois.',
      changedFields: ['comment'],
      moderation: unflagged,
    }
    await prisma.review.update({ where: { id: review.id }, data: { moderatedAt: new Date() } })

    await expect(repository.update(edit)).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    const stored = await prisma.review.findUniqueOrThrow({ where: { id: review.id } })
    expect(stored.comment).toBe('Antes.')
    expect(
      await prisma.reviewAuditEvent.count({ where: { reviewId: review.id, action: 'UPDATED' } }),
    ).toBe(0)
  })

  it('answers 409 while a dispute is open and lets the edit through once it is decided', async () => {
    const input = await newReview({ comment: 'Antes.' })
    const review = await repository.create(input)
    const edit: ReviewChanges = {
      id: review.id,
      tenantId: ids.agency,
      authorUserId: input.authorUserId,
      scores: input.scores,
      comment: 'Depois.',
      changedFields: ['comment'],
      moderation: unflagged,
    }
    const dispute = await prisma.reviewDispute.create({
      data: { tenantId: ids.agency, reviewId: review.id, reason: 'FAKE', details: 'x'.repeat(20) },
    })

    await expect(
      repository.findAuthored({
        reviewId: review.id,
        authorUserId: input.authorUserId,
        tenantId: ids.agency,
      }),
    ).resolves.toMatchObject({ openDispute: true })
    await expect(repository.update(edit)).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    expect((await prisma.review.findUniqueOrThrow({ where: { id: review.id } })).comment).toBe(
      'Antes.',
    )

    await prisma.reviewDispute.update({
      where: { id: dispute.id },
      data: { outcome: 'REJECTED', decidedAt: new Date() },
    })
    await expect(repository.update(edit)).resolves.toMatchObject({
      comment: 'Depois.',
      openDispute: false,
    })
  })

  it('lista as avaliações publicadas de cada avaliado com o atendimento e as notas, mais antigas primeiro', async () => {
    const provider = await prisma.maintenanceProvider.create({
      data: { tenantId: ids.agency, name: 'Elétrica Já', fingerprint: `${slug}-${randomUUID()}` },
    })
    const subject = { type: 'MAINTENANCE_PROVIDER' as const, id: provider.id }
    const agencyReview = await repository.create(await newReview({ subject }))
    const renterReview = await repository.create(
      await newReview({
        subject,
        source: agencyReview.source,
        authorRole: 'RENTER',
        scores: [
          { criterion: 'SERVICE', score: 2 },
          { criterion: 'RESOLUTION', score: 1 },
        ],
      }),
    )
    const hidden = await repository.create(await newReview({ subject }))
    const removed = await repository.create(await newReview({ subject }))
    await prisma.review.update({ where: { id: hidden.id }, data: { status: 'HIDDEN' } })
    await prisma.review.update({
      where: { id: removed.id },
      data: { deletedAt: new Date(), deletedById: ids.owner },
    })
    const query = {
      tenantId: ids.agency,
      subjectType: 'MAINTENANCE_PROVIDER' as const,
      subjectIds: [provider.id],
    }

    await expect(repository.listPublishedReviews(query)).resolves.toEqual([
      {
        subjectId: provider.id,
        reviews: [
          {
            id: agencyReview.id,
            sourceId: agencyReview.source.id,
            scores: [
              { criterion: 'QUALITY', score: 5 },
              { criterion: 'DEADLINE', score: 4 },
              { criterion: 'PRICE', score: 3 },
            ],
            createdAt: agencyReview.createdAt,
          },
          {
            id: renterReview.id,
            sourceId: agencyReview.source.id,
            scores: [
              { criterion: 'SERVICE', score: 2 },
              { criterion: 'RESOLUTION', score: 1 },
            ],
            createdAt: renterReview.createdAt,
          },
        ],
      },
    ])
    await expect(
      repository.listPublishedReviews({ ...query, tenantId: ids.otherAgency }),
    ).resolves.toEqual([])
  })

  it('soma só as avaliações publicadas e não removidas de cada avaliado, no tenant pedido', async () => {
    const published = [
      [5, 5, 5],
      [4, 4, 4],
    ]
    for (const [quality, deadline, price] of published)
      await repository.create(
        await newReview({
          subject: { type: 'MAINTENANCE_PROVIDER', id: ids.otherProvider },
          scores: [
            { criterion: 'QUALITY', score: quality },
            { criterion: 'DEADLINE', score: deadline },
            { criterion: 'PRICE', score: price },
          ],
        }),
      )
    const hidden = await repository.create(
      await newReview({ subject: { type: 'MAINTENANCE_PROVIDER', id: ids.otherProvider } }),
    )
    await prisma.review.update({ where: { id: hidden.id }, data: { status: 'HIDDEN' } })
    const removed = await repository.create(
      await newReview({ subject: { type: 'MAINTENANCE_PROVIDER', id: ids.otherProvider } }),
    )
    await prisma.review.update({
      where: { id: removed.id },
      data: { deletedAt: new Date(), deletedById: ids.owner },
    })

    const scores = await repository.listPublishedScores({
      tenantId: ids.agency,
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: [ids.otherProvider],
    })
    const otherTenant = await repository.listPublishedScores({
      tenantId: ids.otherAgency,
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: [ids.otherProvider],
    })

    expect(scores).toHaveLength(1)
    expect(scores[0].subjectId).toBe(ids.otherProvider)
    expect(scores[0].reviewScores).toHaveLength(2)
    expect(scores[0].reviewScores).toEqual(expect.arrayContaining(published))
    expect(otherTenant).toEqual([])
  })

  it('soma a nota da própria imobiliária e nunca a de outra como avaliada', async () => {
    await repository.create(
      await newReview({ subject: { type: 'AGENCY', id: ids.agency }, comment: 'Atendeu bem.' }),
    )

    await expect(
      repository.listPublishedScores({
        tenantId: ids.agency,
        subjectType: 'AGENCY',
        subjectIds: [ids.agency, ids.otherAgency],
      }),
    ).resolves.toEqual([{ subjectId: ids.agency, reviewScores: [[5, 4, 3]] }])
    await expect(
      repository.listPublishedScores({
        tenantId: ids.otherAgency,
        subjectType: 'AGENCY',
        subjectIds: [ids.agency],
      }),
    ).resolves.toEqual([])
    const comments = await repository.listRecentComments({
      tenantId: ids.agency,
      subject: { type: 'AGENCY', id: ids.agency },
      limit: 5,
    })
    expect(comments.map(({ comment }) => comment)).toEqual(['Atendeu bem.'])
  })

  it('soma a nota de cada corretor avaliado em separado', async () => {
    const brokers = [await createUser(ids.agency, 'AGENT'), await createUser(ids.agency, 'AGENT')]
    const otherBroker = await createUser(ids.agency, 'AGENT')
    for (const broker of [...brokers, otherBroker])
      await repository.create(await newReview({ subject: { type: 'BROKER', id: broker } }))

    const scores = await repository.listPublishedScores({
      tenantId: ids.agency,
      subjectType: 'BROKER',
      subjectIds: brokers,
    })

    expect(scores).toHaveLength(2)
    expect(scores).toEqual(
      expect.arrayContaining(
        brokers.map((subjectId) => ({ subjectId, reviewScores: [[5, 4, 3]] })),
      ),
    )
  })

  it('lista os comentários mais recentes primeiro, sem os vazios e os ocultos', async () => {
    const providerId = (
      await prisma.maintenanceProvider.create({
        data: { tenantId: ids.agency, name: 'Eletro', fingerprint: `${slug}-comments` },
      })
    ).id
    const subject = { type: 'MAINTENANCE_PROVIDER' as const, id: providerId }
    const created = []
    for (const comment of ['Primeiro', null, 'Segundo', 'Oculto', 'Terceiro'])
      created.push(await repository.create(await newReview({ subject, comment })))
    for (const [index, review] of created.entries())
      await prisma.review.update({
        where: { id: review.id },
        data: {
          createdAt: new Date(Date.UTC(2026, 11, 1 + index)),
          status: review.comment === 'Oculto' ? 'HIDDEN' : 'PUBLISHED',
        },
      })

    const comments = await repository.listRecentComments({
      tenantId: ids.agency,
      subject,
      limit: 2,
    })

    expect(comments.map(({ comment }) => comment)).toEqual(['Terceiro', 'Segundo'])
    expect(comments[0]).toMatchObject({ authorRole: 'OWNER', scores: [5, 4, 3] })
    await expect(
      repository.listRecentComments({ tenantId: ids.otherAgency, subject, limit: 5 }),
    ).resolves.toEqual([])
    await expect(
      repository.listRecentComments({
        tenantId: ids.agency,
        subject: { type: 'AGENCY', id: ids.otherAgency },
        limit: 5,
      }),
    ).resolves.toEqual([])
  })
})
