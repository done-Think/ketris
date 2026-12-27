import { describe, expect, it, vi } from 'vitest'

import { UpdateReviewUseCase } from '../../../application/use-cases/update-review.use-case'
import {
  ReviewCriteriaMismatchError,
  ReviewEditWindowClosedError,
  ReviewLockedByModerationError,
  ReviewNotFoundError,
  ReviewRateLimitedError,
} from '../../../domain/errors'
import type { UpdateReviewInput } from '../../../types/review-application'
import {
  agencyOwner,
  createLimiter,
  createModerationNotifier,
  createReviewRepository,
  now,
  renter,
  storedReview,
} from '../../fixtures/review'

const sameScores = storedReview().scores
const input: UpdateReviewInput = {
  actor: agencyOwner,
  reviewId: 'review-1',
  scores: [
    { criterion: 'QUALITY', score: 2 },
    { criterion: 'DEADLINE', score: 4 },
    { criterion: 'PRICE', score: 3 },
  ],
}

function setup({
  repository = createReviewRepository(),
  limiter = createLimiter(),
  at = now,
  notifier = createModerationNotifier(),
} = {}) {
  return {
    useCase: new UpdateReviewUseCase(repository, limiter, notifier, () => at),
    repository,
    limiter,
    notifier,
  }
}

describe('UpdateReviewUseCase', () => {
  it('edita só a avaliação do próprio autor, no tenant em que ela foi gravada', async () => {
    const { useCase, repository } = setup()

    const review = await useCase.execute(input)

    expect(repository.findAuthored).toHaveBeenCalledWith({
      reviewId: 'review-1',
      authorUserId: 'owner-1',
      tenantId: 'tenant-1',
    })
    expect(repository.update).toHaveBeenCalledWith({
      id: 'review-1',
      tenantId: 'tenant-1',
      authorUserId: 'owner-1',
      scores: input.scores,
      comment: null,
      changedFields: ['scores'],
      moderation: { contentFlags: [], moderationStatus: 'APPROVED', receivedNoticeAt: null },
    })
    expect(review.score).toBe(3)
  })

  it('procura a avaliação do inquilino sem o tenant de sistema dele', async () => {
    const { useCase, repository } = setup()

    await useCase.execute({ ...input, actor: renter })

    expect(repository.findAuthored).toHaveBeenCalledWith({
      reviewId: 'review-1',
      authorUserId: renter.userId,
      tenantId: null,
    })
  })

  it('responde como inexistente para avaliação de outra pessoa ou removida', async () => {
    const repository = createReviewRepository({ findAuthored: vi.fn().mockResolvedValue(null) })
    const { useCase } = setup({ repository })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewNotFoundError)
    expect(repository.update).not.toHaveBeenCalled()
  })

  it('permite editar até o fim do 7º dia e recusa depois', async () => {
    const lastInstant = new Date('2026-12-16T02:59:59.999Z')
    await expect(setup({ at: lastInstant }).useCase.execute(input)).resolves.toBeDefined()

    const { useCase, repository } = setup({ at: new Date('2026-12-16T03:00:00.000Z') })
    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewEditWindowClosedError)
    expect(repository.update).not.toHaveBeenCalled()
  })

  it('mantém os critérios da avaliação original', async () => {
    const { useCase } = setup()

    await expect(
      useCase.execute({
        ...input,
        scores: [
          { criterion: 'SERVICE', score: 4 },
          { criterion: 'RESOLUTION', score: 4 },
        ],
      }),
    ).rejects.toBeInstanceOf(ReviewCriteriaMismatchError)
  })

  it('não grava nada quando nada mudou e troca só o comentário quando pedido', async () => {
    const { useCase, repository } = setup()

    await useCase.execute({ ...input, scores: sameScores })
    expect(repository.update).not.toHaveBeenCalled()

    await useCase.execute({ ...input, scores: sameScores, comment: '  Voltou a pingar.  ' })
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({ comment: 'Voltou a pingar.', changedFields: ['comment'] }),
    )
  })

  it('apaga o comentário quando vem vazio e mantém quando não vem', async () => {
    const repository = createReviewRepository({
      findAuthored: vi.fn().mockResolvedValue(storedReview({ comment: 'Antigo' })),
    })
    const { useCase } = setup({ repository })

    await useCase.execute({ ...input, scores: sameScores })
    expect(repository.update).not.toHaveBeenCalled()

    await useCase.execute({ ...input, scores: sameScores, comment: '   ' })
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({ comment: null, changedFields: ['comment'] }),
    )
  })

  it('responde como inexistente quando a avaliação some entre a leitura e a gravação', async () => {
    const repository = createReviewRepository({ update: vi.fn().mockResolvedValue(null) })

    await expect(setup({ repository }).useCase.execute(input)).rejects.toBeInstanceOf(
      ReviewNotFoundError,
    )
  })

  it('conta a edição no limite de tentativas', async () => {
    const { useCase, repository } = setup({ limiter: createLimiter(false) })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewRateLimitedError)
    expect(repository.findAuthored).not.toHaveBeenCalled()
  })
})

describe('UpdateReviewUseCase moderation filter', () => {
  const agencyReview = (overrides: Parameters<typeof storedReview>[0] = {}) =>
    storedReview({
      subject: { type: 'AGENCY', id: 'tenant-1' },
      source: { type: 'CONTRACT', id: 'contract-1' },
      scores: [{ criterion: 'OVERALL', score: 4 }],
      commentVisibility: 'PUBLIC',
      comment: 'Me liga: 11 98888-7777',
      moderationStatus: 'PENDING',
      contentFlags: ['PHONE'],
      ...overrides,
    })
  const repositoryFor = (review: ReturnType<typeof storedReview>) =>
    createReviewRepository({
      findAuthored: vi.fn().mockResolvedValue(review),
      update: vi.fn(async (changes) =>
        storedReview({ ...review, comment: changes.comment, ...changes.moderation }),
      ),
    })

  it('publishes a held review once the author cleans the comment and warns the agency', async () => {
    const review = agencyReview()
    const { useCase, repository, notifier } = setup({ repository: repositoryFor(review) })

    const updated = await useCase.execute({
      actor: agencyOwner,
      reviewId: 'review-1',
      scores: review.scores,
      comment: 'Equipe atenciosa.',
    })

    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: { contentFlags: [], moderationStatus: 'APPROVED', receivedNoticeAt: now },
      }),
    )
    expect(updated.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-1', score: 4 })
  })

  const noticedAt = new Date('2026-12-08T12:00:00.000Z')

  it('holds an approved review again when the new comment has personal data', async () => {
    const review = agencyReview({
      comment: 'Ok',
      moderationStatus: 'APPROVED',
      contentFlags: [],
      receivedNoticeAt: noticedAt,
    })
    const { useCase, repository, notifier } = setup({ repository: repositoryFor(review) })

    await useCase.execute({
      actor: agencyOwner,
      reviewId: 'review-1',
      scores: review.scores,
      comment: 'Escreve para lia@exemplo.com',
    })

    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: {
          contentFlags: ['EMAIL'],
          moderationStatus: 'PENDING',
          receivedNoticeAt: noticedAt,
        },
      }),
    )
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('does not warn again when an approved review is edited', async () => {
    const review = agencyReview({
      comment: 'Ok',
      moderationStatus: 'APPROVED',
      contentFlags: [],
      receivedNoticeAt: noticedAt,
    })
    const { useCase, notifier } = setup({ repository: repositoryFor(review) })

    await useCase.execute({
      actor: agencyOwner,
      reviewId: 'review-1',
      scores: review.scores,
      comment: 'Muito bom',
    })

    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('does not warn again when a review held after the notice is approved again', async () => {
    const review = agencyReview({ receivedNoticeAt: noticedAt })
    const { useCase, repository, notifier } = setup({ repository: repositoryFor(review) })

    const updated = await useCase.execute({
      actor: agencyOwner,
      reviewId: 'review-1',
      scores: review.scores,
      comment: 'Equipe atenciosa.',
    })

    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: { contentFlags: [], moderationStatus: 'APPROVED', receivedNoticeAt: noticedAt },
      }),
    )
    expect(updated.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('refuses with 409 to edit a review with an open dispute and says it cannot be edited', async () => {
    const review = agencyReview({ moderationStatus: 'APPROVED', openDispute: true })
    const { useCase, repository } = setup({ repository: repositoryFor(review) })

    await expect(
      useCase.execute({
        actor: agencyOwner,
        reviewId: 'review-1',
        scores: review.scores,
        comment: 'Outro texto',
      }),
    ).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    expect(repository.update).not.toHaveBeenCalled()
  })

  it('refuses with 409 to edit a review the moderation already decided', async () => {
    const review = agencyReview({ moderatedAt: new Date('2026-12-09T12:00:00.000Z') })
    const { useCase, repository } = setup({ repository: repositoryFor(review) })

    await expect(
      useCase.execute({
        actor: agencyOwner,
        reviewId: 'review-1',
        scores: review.scores,
        comment: 'Outro texto',
      }),
    ).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    expect(repository.update).not.toHaveBeenCalled()
  })
})
