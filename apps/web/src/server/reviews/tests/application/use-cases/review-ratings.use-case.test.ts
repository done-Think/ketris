import { describe, expect, it, vi } from 'vitest'

import { GetPublicReviewRatingsUseCase } from '../../../application/use-cases/get-public-review-ratings.use-case'
import { GetTenantReviewRatingsUseCase } from '../../../application/use-cases/get-tenant-review-ratings.use-case'
import { ListReviewCommentsUseCase } from '../../../application/use-cases/list-review-comments.use-case'
import { ForbiddenError } from '@server/shared/errors'
import { agencyOwner, createReviewRepository, renter } from '../../fixtures/review'

const scores = [
  { subjectId: 'provider-1', reviewScores: [[5, 5, 4], [4, 4], [3]] },
  { subjectId: 'provider-2', reviewScores: [[2, 1]] },
]

describe('GetTenantReviewRatingsUseCase', () => {
  it.each(['OWNER', 'AGENT'] as const)(
    'mostra para %s a nota de cada avaliado, no tenant dele e na ordem pedida',
    async (role) => {
      const repository = createReviewRepository({
        listPublishedScores: vi.fn().mockResolvedValue(scores),
      })

      const ratings = await new GetTenantReviewRatingsUseCase(repository).execute({
        actor: { ...agencyOwner, role },
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: ['provider-3', 'provider-2', 'provider-1', 'provider-2'],
      })

      expect(repository.listPublishedScores).toHaveBeenCalledWith({
        tenantId: 'tenant-1',
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: ['provider-3', 'provider-2', 'provider-1'],
      })
      expect(ratings).toEqual([
        { subjectId: 'provider-3', rating: { average: null, count: 0 } },
        { subjectId: 'provider-2', rating: { average: 1.5, count: 1 } },
        { subjectId: 'provider-1', rating: { average: 3.9, count: 3 } },
      ])
    },
  )

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('não mostra para %s', async (role) => {
    const repository = createReviewRepository()

    await expect(
      new GetTenantReviewRatingsUseCase(repository).execute({
        actor: { ...renter, role },
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: ['provider-1'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(repository.listPublishedScores).not.toHaveBeenCalled()
  })

  it('não consulta o banco sem avaliado', async () => {
    const repository = createReviewRepository()

    await expect(
      new GetTenantReviewRatingsUseCase(repository).execute({
        actor: agencyOwner,
        subjectType: 'BROKER',
        subjectIds: [],
      }),
    ).resolves.toEqual([])
    expect(repository.listPublishedScores).not.toHaveBeenCalled()
  })
})

describe('GetPublicReviewRatingsUseCase', () => {
  it('só mostra a nota pública a partir de 3 avaliações', async () => {
    const repository = createReviewRepository({
      listPublishedScores: vi.fn().mockResolvedValue(scores),
    })

    await expect(
      new GetPublicReviewRatingsUseCase(repository).execute({
        tenantId: 'tenant-1',
        subjectType: 'MAINTENANCE_PROVIDER',
        subjectIds: ['provider-1', 'provider-2'],
      }),
    ).resolves.toEqual([
      { subjectId: 'provider-1', rating: { average: 3.9, count: 3 } },
      { subjectId: 'provider-2', rating: null },
    ])
    await expect(
      new GetPublicReviewRatingsUseCase(repository).execute({
        tenantId: 'tenant-1',
        subjectType: 'AGENCY',
        subjectIds: [],
      }),
    ).resolves.toEqual([])
  })
})

describe('ListReviewCommentsUseCase', () => {
  const subject = { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' } as const
  const comment = {
    id: 'review-1',
    comment: 'Caprichado.',
    authorRole: 'RENTER' as const,
    scores: [5, 4],
    createdAt: new Date('2026-12-08T12:00:00.000Z'),
  }

  it('devolve os últimos comentários com a nota da avaliação, sem identificar o autor', async () => {
    const repository = createReviewRepository({
      listRecentComments: vi.fn().mockResolvedValue([comment]),
    })

    const comments = await new ListReviewCommentsUseCase(repository).execute({
      actor: agencyOwner,
      subject,
    })

    expect(repository.listRecentComments).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      subject,
      limit: 5,
    })
    expect(comments).toEqual([
      {
        id: 'review-1',
        comment: 'Caprichado.',
        authorRole: 'RENTER',
        score: 4.5,
        createdAt: comment.createdAt,
      },
    ])
  })

  it.each([
    [50, 20],
    [0, 1],
    [2.5, 5],
  ])('limita %s comentários a %s', async (limit, expected) => {
    const repository = createReviewRepository()

    await new ListReviewCommentsUseCase(repository).execute({ actor: agencyOwner, subject, limit })

    expect(repository.listRecentComments).toHaveBeenCalledWith(
      expect.objectContaining({ limit: expected }),
    )
  })

  it('não mostra comentários para quem é de fora da imobiliária', async () => {
    await expect(
      new ListReviewCommentsUseCase(createReviewRepository()).execute({ actor: renter, subject }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})
