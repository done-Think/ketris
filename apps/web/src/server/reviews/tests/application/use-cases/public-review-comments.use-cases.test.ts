import { describe, expect, it, vi } from 'vitest'

import type {
  ReviewReportLimiter,
  ReviewReporterKeys,
} from '../../../application/ports/review-report-guard.port'
import { ListPublicReviewCommentsUseCase } from '../../../application/use-cases/list-public-review-comments.use-case'
import { ReportReviewCommentUseCase } from '../../../application/use-cases/report-review-comment.use-case'
import { ReviewNotFoundError, ReviewReportRateLimitedError } from '../../../domain/errors'
import type { PublicReviewCommentRecord } from '../../../types/review-moderation'
import { createPublicCommentRepository } from '../../fixtures/review-moderation'

const createdAt = new Date('2026-12-10T12:00:00.000Z')

function publicComment(
  overrides: Partial<PublicReviewCommentRecord> = {},
): PublicReviewCommentRecord {
  return {
    id: 'review-1',
    subjectType: 'BROKER',
    subjectBrokerId: 'broker-1',
    reviewerType: null,
    sourceType: 'VISIT',
    scores: [
      { criterion: 'SERVICE', score: 5 },
      { criterion: 'QUALITY', score: 4 },
    ],
    comment: 'Atendimento atencioso.',
    createdAt,
    edited: false,
    reply: null,
    ...overrides,
  }
}

describe('ListPublicReviewCommentsUseCase', () => {
  it('shows each comment without the author and says who answered', async () => {
    const repository = createPublicCommentRepository({
      listPublicComments: vi.fn().mockResolvedValue({
        items: [
          publicComment({
            edited: true,
            reply: { authorUserId: 'broker-1', body: 'Obrigado!', createdAt },
          }),
          publicComment({
            id: 'review-2',
            reply: { authorUserId: 'owner-1', body: 'Valeu!', createdAt },
          }),
        ],
        total: 7,
      }),
    })
    const query = {
      subject: { type: 'BROKER' as const, id: 'broker-1', tenantId: 'tenant-1' },
      page: 2,
      pageSize: 5,
    }

    const page = await new ListPublicReviewCommentsUseCase(repository).execute(query)

    expect(repository.listPublicComments).toHaveBeenCalledWith(query)
    expect(page).toMatchObject({ total: 7, page: 2, pageSize: 5 })
    expect(page.items[0]).toEqual({
      id: 'review-1',
      reviewerType: 'VISITOR',
      sourceType: 'VISIT',
      score: 4.5,
      comment: 'Atendimento atencioso.',
      createdAt,
      edited: true,
      reply: { body: 'Obrigado!', createdAt, author: 'BROKER' },
    })
    expect(page.items[1].reply?.author).toBe('AGENCY')
    expect(JSON.stringify(page.items)).not.toContain('owner-1')
  })
})

describe('ReportReviewCommentUseCase', () => {
  function setup(overrides: Parameters<typeof createPublicCommentRepository>[0] = {}) {
    const repository = createPublicCommentRepository(overrides)
    const keys: ReviewReporterKeys = { keyOf: vi.fn().mockReturnValue('hashed-ip') }
    const limiter: ReviewReportLimiter = { consume: vi.fn().mockResolvedValue(true) }
    const useCase = new ReportReviewCommentUseCase(repository, keys, limiter)
    return { repository, keys, limiter, useCase }
  }

  const input = {
    reviewId: 'review-1',
    clientAddress: '203.0.113.7',
    reason: 'OFFENSIVE' as const,
    details: '  ofensivo  ',
  }

  it('records the report with the hashed key, the review tenant and the trimmed details', async () => {
    const { repository, keys, limiter, useCase } = setup()

    await useCase.execute(input)

    expect(keys.keyOf).toHaveBeenCalledWith('203.0.113.7')
    expect(limiter.consume).toHaveBeenCalledWith('hashed-ip')
    expect(repository.createReport).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      reviewId: 'review-1',
      reporterKey: 'hashed-ip',
      reason: 'OFFENSIVE',
      details: 'ofensivo',
    })
  })

  it('stores blank details as null', async () => {
    const { repository, useCase } = setup()

    await useCase.execute({ ...input, details: '   ' })

    expect(repository.createReport).toHaveBeenCalledWith(expect.objectContaining({ details: null }))
  })

  it('accepts a repeated report silently without spending the hourly quota', async () => {
    const { repository, limiter, useCase } = setup({ hasReport: vi.fn().mockResolvedValue(true) })

    await expect(useCase.execute(input)).resolves.toBeUndefined()

    expect(repository.hasReport).toHaveBeenCalledWith('review-1', 'hashed-ip')
    expect(limiter.consume).not.toHaveBeenCalled()
    expect(repository.createReport).not.toHaveBeenCalled()
  })

  it('answers 429 once the hourly quota is over', async () => {
    const { repository, limiter, useCase } = setup()
    vi.mocked(limiter.consume).mockResolvedValue(false)

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewReportRateLimitedError)
    expect(repository.createReport).not.toHaveBeenCalled()
  })

  it('answers 404 for a comment that is not public', async () => {
    const { repository, limiter, useCase } = setup({
      findReportTarget: vi.fn().mockResolvedValue(null),
    })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewNotFoundError)
    expect(limiter.consume).not.toHaveBeenCalled()
    expect(repository.createReport).not.toHaveBeenCalled()
  })
})
