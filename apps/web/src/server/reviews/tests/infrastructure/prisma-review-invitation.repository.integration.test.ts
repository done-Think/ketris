import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { InMemoryRateLimitStore } from '@server/security/rate-limit'

import { IssueVisitReviewInvitationUseCase } from '../../application/use-cases/issue-visit-review-invitation.use-case'
import { SubmitInvitationReviewUseCase } from '../../application/use-cases/submit-invitation-review.use-case'
import { ReviewAlreadyExistsError } from '../../domain/errors'
import { HmacReviewInvitationTokens } from '../../infrastructure/hmac-review-invitation-tokens'
import { PrismaReviewInvitationRepository } from '../../infrastructure/prisma-review-invitation.repository'
import { PrismaReviewRepository } from '../../infrastructure/prisma-review.repository'
import { RateLimitReviewAttemptLimiter } from '../../infrastructure/rate-limit-review-attempt-limiter'
import { createModerationNotifier } from '../fixtures/review'
import type {
  InvitationReviewInput,
  VisitReviewInvitationRequest,
} from '../../types/review-invitation'

const repository = new PrismaReviewInvitationRepository()
const reviews = new PrismaReviewRepository()
const tokens = new HmacReviewInvitationTokens(() => 'integration-secret')
const slug = 'review-invitation-' + randomUUID()
const tenantIds: string[] = []
const ids = { agency: '', otherAgency: '', broker: '', otherBroker: '', owner: '' }

async function createTenant(suffix: string) {
  const tenant = await prisma.tenant.create({
    data: { name: `Convites ${suffix}`, slug: `${slug}-${suffix}` },
  })
  tenantIds.push(tenant.id)
  return tenant.id
}

async function createUser(tenantId: string, role: 'OWNER' | 'AGENT' | 'RENTER', email?: string) {
  const user = await prisma.user.create({
    data: {
      tenantId,
      name: `Pessoa ${role}`,
      email: email ?? `${slug}-${randomUUID()}@example.test`,
      passwordHash: 'x',
      role,
    },
  })
  return user.id
}

async function createVisit(tenantId = ids.agency, responsibleId = ids.broker) {
  const start = new Date(Date.now() - 2 * 60 * 60 * 1000)
  const visit = await prisma.agendaEvent.create({
    data: {
      tenantId,
      responsibleId,
      title: 'Visita',
      type: 'VISIT',
      status: 'COMPLETED',
      start,
      end: new Date(start.getTime() + 60 * 60 * 1000),
      participantName: 'Lia Souza',
      participantPhone: '(11) 98888-7777',
    },
  })
  return visit
}

async function request(
  overrides: Partial<VisitReviewInvitationRequest> = {},
): Promise<VisitReviewInvitationRequest> {
  const visit = await createVisit(overrides.tenantId, overrides.brokerId)
  return {
    tenantId: ids.agency,
    visitId: visit.id,
    brokerId: ids.broker,
    recipientName: 'Lia Souza',
    email: `${randomUUID()}@cliente.test`,
    phone: '(11) 98888-7777',
    propertyLabel: 'Apto 12',
    visitAt: visit.start,
    actorUserId: ids.owner,
    ...overrides,
  }
}

function issueUseCase(notifier = { invited: vi.fn().mockResolvedValue(undefined) }) {
  return new IssueVisitReviewInvitationUseCase(repository, tokens, notifier, () => randomUUID())
}

function submitUseCase() {
  return new SubmitInvitationReviewUseCase(
    repository,
    tokens,
    new RateLimitReviewAttemptLimiter(new InMemoryRateLimitStore()),
    createModerationNotifier(),
  )
}

const answer = (token: string, broker = 5, agency = 4): InvitationReviewInput => ({
  token,
  broker: [{ criterion: 'SERVICE', score: broker }],
  agency: [{ criterion: 'SERVICE', score: agency }],
  comment: 'Muito atencioso.',
})

describe('PrismaReviewInvitationRepository', () => {
  beforeAll(async () => {
    ids.agency = await createTenant('agency')
    ids.otherAgency = await createTenant('other')
    ids.owner = await createUser(ids.agency, 'OWNER')
    ids.broker = await createUser(ids.agency, 'AGENT')
    ids.otherBroker = await createUser(ids.otherAgency, 'AGENT')
  }, 60_000)

  afterAll(async () => {
    for (const tenantId of tenantIds) await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('cria um convite por visita, guarda só o hash do link e avisa uma vez', async () => {
    const notifier = { invited: vi.fn().mockResolvedValue(undefined) }
    const input = await request()

    const [first, second] = await Promise.all([
      issueUseCase(notifier).execute(input),
      issueUseCase(notifier).execute(input),
    ])

    expect(second?.id).toBe(first?.id)
    expect(await prisma.reviewInvitation.count({ where: { visitId: input.visitId } })).toBe(1)
    const stored = await prisma.reviewInvitation.findFirstOrThrow({
      where: { visitId: input.visitId },
    })
    const { token, tokenHash } = tokens.issue(stored.id)
    expect(stored.tokenHash).toBe(tokenHash)
    expect(JSON.stringify(stored)).not.toContain(token)
    expect(notifier.invited).toHaveBeenCalledTimes(1)
  })

  it('não convida de novo o mesmo contato para o mesmo corretor em 30 dias, mas convida para outro', async () => {
    const email = `${randomUUID()}@cliente.test`
    const otherBroker = await createUser(ids.agency, 'AGENT')

    expect(await issueUseCase().execute(await request({ email }))).not.toBeNull()
    expect(await issueUseCase().execute(await request({ email }))).toBeNull()
    expect(
      await issueUseCase().execute(await request({ email, brokerId: otherBroker })),
    ).not.toBeNull()
  })

  it('convida o mesmo contato de novo quando o último convite tem mais de 30 dias', async () => {
    const email = `${randomUUID()}@cliente.test`
    const first = await issueUseCase().execute(await request({ email }))
    await prisma.reviewInvitation.update({
      where: { id: first!.id },
      data: { createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
    })

    expect(await issueUseCase().execute(await request({ email }))).not.toBeNull()
  })

  it('não convida o e-mail de alguém da equipe e liga o convite à conta de cliente', async () => {
    const staffEmail = `${slug}-staff@example.test`
    await createUser(ids.agency, 'AGENT', staffEmail)
    const renterEmail = `${slug}-renter@example.test`
    const renterId = await createUser(ids.agency, 'RENTER', renterEmail)

    expect(
      await issueUseCase().execute(await request({ email: staffEmail.toUpperCase() })),
    ).toBeNull()
    const invitation = await issueUseCase().execute(await request({ email: renterEmail }))

    expect(invitation?.recipientUserId).toBe(renterId)
  })

  it('não acha o convite de outra imobiliária pela visita', async () => {
    const invitation = await issueUseCase().execute(await request())

    await expect(repository.findByVisit(ids.otherAgency, invitation!.visitId)).resolves.toBeNull()
  })

  it('grava as duas notas ligadas ao convite e recusa a segunda resposta (duas abas)', async () => {
    const invitation = await issueUseCase().execute(await request())
    const { token } = tokens.issue(invitation!.id)

    const results = await Promise.allSettled([
      submitUseCase().execute(answer(token)),
      submitUseCase().execute(answer(token, 1, 1)),
    ])

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find(({ status }) => status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(ReviewAlreadyExistsError)
    const stored = await prisma.review.findMany({
      where: { invitationId: invitation!.id },
      include: { scores: true, auditEvents: true },
    })
    expect(stored.map(({ subjectType }) => subjectType).sort()).toEqual(['AGENCY', 'BROKER'])
    expect(stored.every(({ sourceVisitId }) => sourceVisitId === invitation!.visitId)).toBe(true)
    expect(stored.every(({ comment }) => comment === 'Muito atencioso.')).toBe(true)
    expect(stored.every(({ auditEvents }) => auditEvents[0]?.action === 'CREATED')).toBe(true)
  })

  it('ao virar "não compareceu" esconde as notas com histórico e volta a publicar ao corrigir', async () => {
    const input = await request()
    const invitation = await issueUseCase().execute(input)
    await submitUseCase().execute(answer(tokens.issue(invitation!.id).token))
    const change = { tenantId: ids.agency, visitId: input.visitId, actorUserId: ids.owner }

    await expect(repository.cancel(change)).resolves.toBe(true)
    await expect(repository.cancel(change)).resolves.toBe(false)
    const hidden = await prisma.review.findMany({
      where: { invitationId: invitation!.id },
      include: { auditEvents: { orderBy: { createdAt: 'asc' } } },
    })
    expect(hidden.every(({ status }) => status === 'HIDDEN')).toBe(true)
    expect(hidden.every(({ auditEvents }) => auditEvents.at(-1)?.action === 'HIDDEN')).toBe(true)
    await expect(repository.findByVisit(ids.agency, input.visitId)).resolves.toMatchObject({
      canceledAt: expect.any(Date),
    })

    await issueUseCase().execute(input)

    const restored = await prisma.review.findMany({
      where: { invitationId: invitation!.id },
      include: { auditEvents: { orderBy: { createdAt: 'asc' } } },
    })
    expect(restored.every(({ status }) => status === 'PUBLISHED')).toBe(true)
    expect(restored.every(({ auditEvents }) => auditEvents.at(-1)?.action === 'RESTORED')).toBe(
      true,
    )
    await expect(repository.findByVisit(ids.agency, input.visitId)).resolves.toMatchObject({
      canceledAt: null,
    })
  })

  it('a nota pública da imobiliária e do corretor conta as respostas do convite', async () => {
    const broker = await createUser(ids.agency, 'AGENT')
    for (const score of [5, 4, 4]) {
      const invitation = await issueUseCase().execute(await request({ brokerId: broker }))
      await submitUseCase().execute(answer(tokens.issue(invitation!.id).token, score, score))
    }

    const scores = await reviews.listPublicSubjectScores({
      subjectType: 'BROKER',
      subjects: [{ id: broker, tenantId: ids.agency }],
    })

    expect(scores).toEqual([{ subjectId: broker, reviewScores: [[5], [4], [4]] }])
  })

  it('o banco recusa convite que vence antes da visita e nota de convite fora de visita', async () => {
    const visit = await createVisit()

    await expect(
      prisma.reviewInvitation.create({
        data: {
          tenantId: ids.agency,
          visitId: visit.id,
          brokerId: ids.broker,
          recipientName: 'Lia',
          phone: '11988887777',
          contactKey: 'phone:11988887777',
          tokenHash: randomUUID(),
          visitAt: visit.start,
          expiresAt: new Date(visit.start.getTime() - 1),
        },
      }),
    ).rejects.toThrow()

    const invitation = await issueUseCase().execute(await request())
    await expect(
      prisma.$executeRaw`UPDATE reviews SET "invitationId" = ${invitation!.id}
        WHERE "tenantId" = ${ids.agency} AND "sourceType" <> 'VISIT'`,
    ).resolves.toBe(0)
    await expect(
      prisma.$executeRaw`UPDATE reviews SET "sourceType" = 'CONTRACT'
        WHERE "invitationId" IS NOT NULL AND "tenantId" = ${ids.agency}`,
    ).rejects.toThrow()
  })
})
