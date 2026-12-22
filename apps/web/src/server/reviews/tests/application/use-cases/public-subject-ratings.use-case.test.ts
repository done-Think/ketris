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

const visit = (score: number) => ({
  reviewerType: 'VISITOR' as const,
  sourceType: 'VISIT' as const,
  scores: [{ criterion: 'SERVICE' as const, score }],
})

const contract = (
  reviewerType: 'RENTER' | 'LANDLORD',
  overall: number,
  extra: { criterion: 'SERVICE' | 'MAINTENANCE_SPEED' | 'BILLING_CLARITY'; score: number }[] = [],
) => ({
  reviewerType,
  sourceType: 'CONTRACT' as const,
  scores: [{ criterion: 'OVERALL' as const, score: overall }, ...extra],
})

describe('GetPublicReviewSummaryUseCase', () => {
  it('devolve a nota e quantas avaliações há em cada faixa de 5 a 1', async () => {
    const repository = createReviewRepository({
      listPublicSubjectReviews: vi.fn().mockResolvedValue([visit(5), visit(5), visit(4), visit(2)]),
    })
    const subject = { id: 'broker-1', tenantId: 'tenant-1' }

    const summary = await new GetPublicReviewSummaryUseCase(repository).execute('BROKER', subject)

    expect(repository.listPublicSubjectReviews).toHaveBeenCalledWith({
      subjectType: 'BROKER',
      subject,
    })
    expect(summary).toEqual({
      rating: { average: 4, count: 4 },
      distribution: [2, 1, 0, 1, 0],
      reviewerTypes: [],
      criteria: [],
    })
  })

  it('separa a nota da imobiliária por inquilino, proprietário e visitante, cada avaliação valendo 1', async () => {
    const repository = createReviewRepository({
      listPublicSubjectReviews: vi.fn().mockResolvedValue([
        visit(4),
        visit(4),
        visit(5),
        contract('RENTER', 5, [{ criterion: 'MAINTENANCE_SPEED', score: 1 }]),
        contract('RENTER', 4, [{ criterion: 'MAINTENANCE_SPEED', score: 2 }]),
        contract('RENTER', 5, [{ criterion: 'MAINTENANCE_SPEED', score: 3 }]),
        contract('LANDLORD', 2, [{ criterion: 'BILLING_CLARITY', score: 4 }]),
        {
          reviewerType: null,
          sourceType: 'VISIT' as const,
          scores: [{ criterion: 'SERVICE', score: 3 }],
        },
      ]),
    })
    const subject = { id: 'tenant-1', tenantId: 'tenant-1' }

    const summary = await new GetPublicReviewSummaryUseCase(repository).execute('AGENCY', subject)

    expect(summary).toEqual({
      rating: { average: 4, count: 8 },
      distribution: [3, 3, 1, 1, 0],
      reviewerTypes: [
        { type: 'RENTER', rating: { average: 4.7, count: 3 }, count: 3 },
        { type: 'LANDLORD', rating: null, count: 1 },
        { type: 'VISITOR', rating: { average: 4, count: 4 }, count: 4 },
      ],
      criteria: [
        { criterion: 'MAINTENANCE_SPEED', average: 2, count: 3 },
        { criterion: 'BILLING_CLARITY', average: null, count: 1 },
      ],
    })
  })

  it('não mostra nada com menos de 3 avaliações no total', async () => {
    const repository = createReviewRepository({
      listPublicSubjectReviews: vi.fn().mockResolvedValue([contract('RENTER', 5), visit(4)]),
    })

    await expect(
      new GetPublicReviewSummaryUseCase(repository).execute('AGENCY', {
        id: 'tenant-1',
        tenantId: 'tenant-1',
      }),
    ).resolves.toBeNull()
  })
})
