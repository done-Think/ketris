import { ForbiddenError } from '@server/shared/errors'
import { describe, expect, it, vi } from 'vitest'

import { GetTenantReviewSummariesUseCase } from '../../../application/use-cases/get-tenant-review-summaries.use-case'
import { agencyOwner, createReviewRepository, renter } from '../../fixtures/review'

const published = [
  {
    subjectId: 'provider-1',
    reviews: [
      {
        id: 'review-1',
        sourceId: 'ticket-1',
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
        scores: [{ criterion: 'SERVICE' as const, score: 4 }],
      },
    ],
  },
]

describe('GetTenantReviewSummariesUseCase', () => {
  it('resume cada avaliado pedido, só no tenant de quem lê, inclusive quem não tem avaliação', async () => {
    const repository = createReviewRepository({
      listPublishedReviews: vi.fn().mockResolvedValue(published),
    })

    const summaries = await new GetTenantReviewSummariesUseCase(repository).execute({
      actor: agencyOwner,
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: ['provider-1', 'provider-2', 'provider-1'],
    })

    expect(repository.listPublishedReviews).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: ['provider-1', 'provider-2'],
    })
    expect(
      summaries.map(({ subjectId, rating, sourceCount }) => [subjectId, rating, sourceCount]),
    ).toEqual([
      ['provider-1', { average: 4, count: 1 }, 1],
      ['provider-2', { average: null, count: 0 }, 0],
    ])
  })

  it('não consulta nada sem avaliados pedidos', async () => {
    const repository = createReviewRepository()

    await expect(
      new GetTenantReviewSummariesUseCase(repository).execute({
        actor: agencyOwner,
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: [],
      }),
    ).resolves.toEqual([])
    expect(repository.listPublishedReviews).not.toHaveBeenCalled()
  })

  it('recusa quem não é da equipe da imobiliária', async () => {
    const repository = createReviewRepository()

    await expect(
      new GetTenantReviewSummariesUseCase(repository).execute({
        actor: renter,
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: ['provider-1'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repository.listPublishedReviews).not.toHaveBeenCalled()
  })
})
