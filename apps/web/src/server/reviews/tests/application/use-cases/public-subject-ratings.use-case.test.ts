import { describe, expect, it, vi } from 'vitest'

import { GetMarketplaceRatingsUseCase } from '../../../application/use-cases/get-marketplace-ratings.use-case'
import { GetPublicReviewSummaryUseCase } from '../../../application/use-cases/get-public-review-summary.use-case'
import { createReviewRepository } from '../../fixtures/review'

describe('GetMarketplaceRatingsUseCase', () => {
  it('só mostra nota de quem tem pelo menos 3 avaliações publicadas', async () => {
    const repository = createReviewRepository({
      listPublicSubjectScores: vi.fn().mockResolvedValue([
        { subjectId: 'tenant-1', reviewScores: [[5], [4], [4]] },
        { subjectId: 'tenant-2', reviewScores: [[5], [5]] },
      ]),
    })
    const query = {
      subjectType: 'AGENCY' as const,
      subjects: [
        { id: 'tenant-1', tenantId: 'tenant-1' },
        { id: 'tenant-2', tenantId: 'tenant-2' },
        { id: 'tenant-3', tenantId: 'tenant-3' },
      ],
    }

    const ratings = await new GetMarketplaceRatingsUseCase(repository).execute(query)

    expect(repository.listPublicSubjectScores).toHaveBeenCalledWith(query)
    expect(ratings).toEqual([
      { subjectId: 'tenant-1', rating: { average: 4.3, count: 3 } },
      { subjectId: 'tenant-2', rating: null },
      { subjectId: 'tenant-3', rating: null },
    ])
  })
})

describe('GetPublicReviewSummaryUseCase', () => {
  it('devolve a nota e quantas avaliações há em cada faixa de 5 a 1', async () => {
    const repository = createReviewRepository({
      listPublicSubjectScores: vi
        .fn()
        .mockResolvedValue([{ subjectId: 'broker-1', reviewScores: [[5], [5], [4], [2]] }]),
    })
    const subject = { id: 'broker-1', tenantId: 'tenant-1' }

    const summary = await new GetPublicReviewSummaryUseCase(repository).execute('BROKER', subject)

    expect(repository.listPublicSubjectScores).toHaveBeenCalledWith({
      subjectType: 'BROKER',
      subjects: [subject],
    })
    expect(summary).toEqual({
      rating: { average: 4, count: 4 },
      distribution: [2, 1, 0, 1, 0],
    })
  })

  it('não mostra resumo com menos de 3 avaliações', async () => {
    const repository = createReviewRepository({
      listPublicSubjectScores: vi
        .fn()
        .mockResolvedValue([{ subjectId: 'broker-1', reviewScores: [[5], [4]] }]),
    })

    await expect(
      new GetPublicReviewSummaryUseCase(repository).execute('BROKER', {
        id: 'broker-1',
        tenantId: 'tenant-1',
      }),
    ).resolves.toBeNull()
  })
})
