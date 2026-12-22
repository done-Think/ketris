import { describe, expect, it, vi } from 'vitest'

import { UpdateReviewUseCase } from '../../../application/use-cases/update-review.use-case'
import {
  ReviewCriteriaMismatchError,
  ReviewEditWindowClosedError,
  ReviewNotFoundError,
  ReviewRateLimitedError,
} from '../../../domain/errors'
import type { UpdateReviewInput } from '../../../types/review-application'
import {
  agencyOwner,
  createLimiter,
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
} = {}) {
  return { useCase: new UpdateReviewUseCase(repository, limiter, () => at), repository, limiter }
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
