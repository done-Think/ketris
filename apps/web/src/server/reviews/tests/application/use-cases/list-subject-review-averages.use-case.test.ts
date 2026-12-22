import { describe, expect, it, vi } from 'vitest'

import { ListSubjectReviewAveragesUseCase } from '../../../application/use-cases/list-subject-review-averages.use-case'
import { createReviewRepository } from '../../fixtures/review'

const at = new Date('2026-12-01T12:00:00.000Z')

describe('ListSubjectReviewAveragesUseCase', () => {
  it('devolve a nota de cada avaliação publicada do avaliado, na ordem em que chegaram', async () => {
    const repository = createReviewRepository({
      listPublishedReviews: vi.fn().mockResolvedValue([
        {
          subjectId: 'provider-1',
          reviews: [
            {
              id: 'r1',
              sourceId: 'ticket-1',
              createdAt: at,
              scores: [
                { criterion: 'SERVICE', score: 2 },
                { criterion: 'RESOLUTION', score: 1 },
              ],
            },
            { id: 'r2', sourceId: 'ticket-2', createdAt: at, scores: [] },
          ],
        },
      ]),
    })

    await expect(
      new ListSubjectReviewAveragesUseCase(repository).execute({
        tenantId: 'tenant-1',
        subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
      }),
    ).resolves.toEqual([{ reviewId: 'r1', average: 1.5 }])
    expect(repository.listPublishedReviews).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: ['provider-1'],
    })
  })

  it('devolve vazio para quem não tem avaliação', async () => {
    await expect(
      new ListSubjectReviewAveragesUseCase(createReviewRepository()).execute({
        tenantId: 'tenant-1',
        subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
      }),
    ).resolves.toEqual([])
  })
})
