import { describe, expect, it, vi } from 'vitest'

import { CreateReviewUseCase } from '../../../application/use-cases/create-review.use-case'
import {
  ReviewAlreadyExistsError,
  ReviewCriteriaMismatchError,
  ReviewInvalidScoreError,
  ReviewNotEligibleError,
  ReviewRateLimitedError,
  ReviewSourceNotFoundError,
  ReviewWindowClosedError,
} from '../../../domain/errors'
import type { CreateReviewInput } from '../../../types/review-application'
import {
  agencyOwner,
  createLimiter,
  createModerationNotifier,
  createReviewRepository,
  createTicketSource,
  now,
  participation,
  renter,
} from '../../fixtures/review'

const input: CreateReviewInput = {
  actor: agencyOwner,
  source: { type: 'MAINTENANCE_TICKET', id: 'ticket-1' },
  scores: [
    { criterion: 'PRICE', score: 3 },
    { criterion: 'QUALITY', score: 5 },
    { criterion: 'DEADLINE', score: 4 },
  ],
  comment: '  Resolveu no mesmo dia.  ',
}

function setup({
  source = createTicketSource(),
  repository = createReviewRepository(),
  limiter = createLimiter(),
  at = now,
  notifier = createModerationNotifier(),
} = {}) {
  const useCase = new CreateReviewUseCase(repository, [source], limiter, notifier, () => at)
  return { useCase, repository, source, limiter, notifier }
}

describe('CreateReviewUseCase', () => {
  it('grava a avaliação de quem participou, com as notas na ordem dos critérios', async () => {
    const { useCase, repository, source } = setup()

    const review = await useCase.execute(input)

    expect(source.findParticipation).toHaveBeenCalledWith('ticket-1', agencyOwner)
    expect(repository.create).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      authorUserId: 'owner-1',
      authorRole: 'OWNER',
      subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
      source: { type: 'MAINTENANCE_TICKET', id: 'ticket-1' },
      reviewerType: null,
      contractPeriod: null,
      scores: [
        { criterion: 'QUALITY', score: 5 },
        { criterion: 'DEADLINE', score: 4 },
        { criterion: 'PRICE', score: 3 },
      ],
      comment: 'Resolveu no mesmo dia.',
      moderation: {
        commentVisibility: 'TENANT_ONLY',
        contentFlags: [],
        moderationStatus: 'APPROVED',
        receivedNoticeAt: null,
      },
    })
    expect(review).toMatchObject({ id: 'review-new', score: 4, status: 'PUBLISHED' })
    expect(review.editableUntil).toEqual(new Date('2026-12-16T03:00:00.000Z'))
  })

  it('grava a avaliação do inquilino no tenant do evento, não no tenant dele', async () => {
    const source = createTicketSource(
      participation({ criteria: ['SERVICE', 'RESOLUTION'], tenantId: 'tenant-1' }),
    )
    const { useCase, repository } = setup({ source })

    await useCase.execute({
      actor: renter,
      source: input.source,
      scores: [
        { criterion: 'SERVICE', score: 5 },
        { criterion: 'RESOLUTION', score: 4 },
      ],
    })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', authorRole: 'RENTER', comment: null }),
    )
  })

  it('responde como inexistente quando a origem não existe ou é de outra imobiliária', async () => {
    const { useCase, repository } = setup({ source: createTicketSource(null) })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewSourceNotFoundError)
    await expect(
      useCase.execute({ ...input, source: { type: 'VISIT', id: 'visit-1' } }),
    ).rejects.toBeInstanceOf(ReviewSourceNotFoundError)
    expect(repository.create).not.toHaveBeenCalled()
  })

  it.each([
    ['o chamado ainda não foi concluído', participation({ completedAt: null })],
    ['o papel não tem critério para avaliar', participation({ criteria: [] })],
    ['o chamado não tem avaliado definido', participation({ subject: null })],
  ])('recusa quando %s', async (_, result) => {
    const { useCase, repository } = setup({ source: createTicketSource(result) })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewNotEligibleError)
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('recusa depois do fim do 30º dia em São Paulo', async () => {
    const { useCase, repository } = setup({ at: new Date('2027-01-01T03:00:00.000Z') })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewWindowClosedError)
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('recusa nota inválida e critério que o papel não avalia', async () => {
    const { useCase, repository } = setup()

    await expect(
      useCase.execute({
        ...input,
        scores: [...input.scores.slice(1), { criterion: 'PRICE', score: 0 }],
      }),
    ).rejects.toBeInstanceOf(ReviewInvalidScoreError)
    await expect(
      useCase.execute({
        ...input,
        scores: [...input.scores.slice(1), { criterion: 'SERVICE', score: 3 }],
      }),
    ).rejects.toBeInstanceOf(ReviewCriteriaMismatchError)
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('para no limite de tentativas antes de consultar a origem', async () => {
    const { useCase, source, limiter } = setup({ limiter: createLimiter(false) })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewRateLimitedError)
    expect(limiter.consume).toHaveBeenCalledWith('owner-1')
    expect(source.findParticipation).not.toHaveBeenCalled()
  })

  it('repassa a recusa do banco quando a pessoa já avaliou essa origem', async () => {
    const repository = createReviewRepository({
      create: async () => {
        throw new ReviewAlreadyExistsError()
      },
    })
    const { useCase } = setup({ repository })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewAlreadyExistsError)
  })
})

describe('CreateReviewUseCase moderation filter', () => {
  const contractSource = (subject = { type: 'AGENCY' as const, id: 'tenant-1' }) => ({
    type: 'CONTRACT' as const,
    findParticipation: vi
      .fn()
      .mockResolvedValue(participation({ subject, criteria: ['SERVICE', 'RESOLUTION'] })),
  })
  const contractInput: CreateReviewInput = {
    actor: renter,
    source: { type: 'CONTRACT', id: 'contract-1' },
    scores: [
      { criterion: 'SERVICE', score: 4 },
      { criterion: 'RESOLUTION', score: 5 },
    ],
  }

  it('publishes a clean comment about the agency and warns the agency', async () => {
    const { useCase, repository, notifier } = setup({ source: contractSource() })

    await useCase.execute({ ...contractInput, comment: 'Equipe atenciosa.' })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: {
          commentVisibility: 'PUBLIC',
          contentFlags: [],
          moderationStatus: 'APPROVED',
          receivedNoticeAt: now,
        },
      }),
    )
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-new', score: 4.5 })
  })

  it('holds a comment with a phone number and does not warn anyone yet', async () => {
    const { useCase, repository, notifier } = setup({ source: contractSource() })

    const review = await useCase.execute({ ...contractInput, comment: 'Me liga: 11 98888-7777' })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: {
          commentVisibility: 'PUBLIC',
          contentFlags: ['PHONE'],
          moderationStatus: 'PENDING',
          receivedNoticeAt: null,
        },
      }),
    )
    expect(review.moderationStatus).toBe('PENDING')
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('keeps maintenance reviews inside the agency without the filter and without the notice', async () => {
    const { useCase, repository, notifier } = setup()

    await useCase.execute({ ...input, comment: 'Me liga: 11 98888-7777' })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: {
          commentVisibility: 'TENANT_ONLY',
          contentFlags: [],
          moderationStatus: 'APPROVED',
          receivedNoticeAt: null,
        },
      }),
    )
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })
})
