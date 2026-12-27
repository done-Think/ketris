import { describe, expect, it, vi } from 'vitest'

import type { AgencyProfileRepository } from '../../../application/ports/agency-profile-repository.port'
import type { BrokerProfileRepository } from '../../../application/ports/broker-profile-repository.port'
import type { PublicReviewComments } from '../../../application/ports/public-review-comments.port'
import {
  ListAgencyReviewCommentsUseCase,
  ListBrokerReviewCommentsUseCase,
  ReportReviewCommentUseCase,
} from '../../../application/use-cases/review-comments.use-case'
import {
  AgencyProfileNotFoundError,
  BrokerProfileNotFoundError,
  ReviewCommentNotFoundError,
} from '../../../domain/errors'
import type { ReviewCommentSubject } from '../../../types/review-comments'

const page = { items: [], total: 0, page: 1, pageSize: 5 }

function createComments(): PublicReviewComments {
  return {
    commentsOf: vi.fn().mockResolvedValue(page),
    report: vi.fn().mockResolvedValue(undefined),
    subjectOf: vi.fn().mockResolvedValue(null),
  }
}

function agencies(profile: { id: string } | null) {
  return {
    findPublishedById: vi.fn().mockResolvedValue(profile),
  } as unknown as AgencyProfileRepository
}

function brokers(profile: { id: string; tenantId: string } | null) {
  return {
    findPublishedById: vi.fn().mockResolvedValue(profile),
  } as unknown as BrokerProfileRepository
}

describe('ListAgencyReviewCommentsUseCase', () => {
  it('lists the comments of a published agency in its own tenant', async () => {
    const comments = createComments()
    const repository = agencies({ id: 'tenant-1' })

    await expect(
      new ListAgencyReviewCommentsUseCase(repository, comments).execute({
        id: 'tenant-1',
        page: 1,
        pageSize: 5,
      }),
    ).resolves.toEqual(page)

    expect(repository.findPublishedById).toHaveBeenCalledWith('tenant-1')
    expect(comments.commentsOf).toHaveBeenCalledWith(
      'AGENCY',
      { id: 'tenant-1', tenantId: 'tenant-1' },
      { id: 'tenant-1', page: 1, pageSize: 5 },
    )
  })

  it('answers 404 for an agency without a published profile', async () => {
    const comments = createComments()

    await expect(
      new ListAgencyReviewCommentsUseCase(agencies(null), comments).execute({
        id: 'tenant-1',
        page: 1,
        pageSize: 5,
      }),
    ).rejects.toBeInstanceOf(AgencyProfileNotFoundError)
    expect(comments.commentsOf).not.toHaveBeenCalled()
  })
})

describe('ListBrokerReviewCommentsUseCase', () => {
  it('lists the comments of a published broker inside the broker tenant', async () => {
    const comments = createComments()

    await new ListBrokerReviewCommentsUseCase(
      brokers({ id: 'broker-1', tenantId: 'tenant-1' }),
      comments,
    ).execute({ id: 'broker-1', page: 2, pageSize: 5 })

    expect(comments.commentsOf).toHaveBeenCalledWith(
      'BROKER',
      { id: 'broker-1', tenantId: 'tenant-1' },
      { id: 'broker-1', page: 2, pageSize: 5 },
    )
  })

  it('answers 404 for a broker without a published profile', async () => {
    const comments = createComments()

    await expect(
      new ListBrokerReviewCommentsUseCase(brokers(null), comments).execute({
        id: 'broker-1',
        page: 1,
        pageSize: 5,
      }),
    ).rejects.toBeInstanceOf(BrokerProfileNotFoundError)
    expect(comments.commentsOf).not.toHaveBeenCalled()
  })
})

describe('ReportReviewCommentUseCase', () => {
  const report = {
    reviewId: 'review-1',
    clientAddress: '203.0.113.7',
    reason: 'FAKE' as const,
    details: null,
  }

  function commentsAbout(subject: ReviewCommentSubject | null): PublicReviewComments {
    return { ...createComments(), subjectOf: vi.fn().mockResolvedValue(subject) }
  }

  it('hands the report of a comment on a published agency to the reviews module', async () => {
    const comments = commentsAbout({ type: 'AGENCY', id: 'tenant-1', tenantId: 'tenant-1' })
    const agencyRepository = agencies({ id: 'tenant-1' })

    await new ReportReviewCommentUseCase(agencyRepository, brokers(null), comments).execute(report)

    expect(comments.subjectOf).toHaveBeenCalledWith('review-1')
    expect(agencyRepository.findPublishedById).toHaveBeenCalledWith('tenant-1')
    expect(comments.report).toHaveBeenCalledWith(report)
  })

  it('hands the report of a comment on a published broker of the same agency', async () => {
    const comments = commentsAbout({ type: 'BROKER', id: 'broker-1', tenantId: 'tenant-1' })
    const brokerRepository = brokers({ id: 'broker-1', tenantId: 'tenant-1' })

    await new ReportReviewCommentUseCase(agencies(null), brokerRepository, comments).execute(report)

    expect(brokerRepository.findPublishedById).toHaveBeenCalledWith('broker-1')
    expect(comments.report).toHaveBeenCalledWith(report)
  })

  it.each([
    ['a review out of the public list', null, agencies({ id: 'tenant-1' }), brokers(null)],
    [
      'an agency without a published profile',
      { type: 'AGENCY' as const, id: 'tenant-1', tenantId: 'tenant-1' },
      agencies(null),
      brokers(null),
    ],
    [
      'an inactive broker or one without a published profile',
      { type: 'BROKER' as const, id: 'broker-1', tenantId: 'tenant-1' },
      agencies({ id: 'tenant-1' }),
      brokers(null),
    ],
    [
      'a broker that is now in another agency',
      { type: 'BROKER' as const, id: 'broker-1', tenantId: 'tenant-1' },
      agencies({ id: 'tenant-1' }),
      brokers({ id: 'broker-1', tenantId: 'tenant-2' }),
    ],
  ])(
    'answers 404 for %s and stores nothing',
    async (_case, subject, agencyRepository, brokerRepository) => {
      const comments = commentsAbout(subject)

      await expect(
        new ReportReviewCommentUseCase(agencyRepository, brokerRepository, comments).execute(
          report,
        ),
      ).rejects.toBeInstanceOf(ReviewCommentNotFoundError)
      expect(comments.report).not.toHaveBeenCalled()
    },
  )
})
