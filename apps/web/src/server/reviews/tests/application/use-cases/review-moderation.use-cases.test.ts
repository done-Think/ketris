import { describe, expect, it, vi } from 'vitest'

import { DecideReviewModerationUseCase } from '../../../application/use-cases/decide-review-moderation.use-case'
import { GetReviewModerationDetailUseCase } from '../../../application/use-cases/get-review-moderation-detail.use-case'
import { GetReviewModerationSummaryUseCase } from '../../../application/use-cases/get-review-moderation-summary.use-case'
import { ListReviewModerationQueueUseCase } from '../../../application/use-cases/list-review-moderation-queue.use-case'
import {
  ReviewModerationConflictError,
  ReviewNothingToModerateError,
  ReviewNotFoundError,
} from '../../../domain/errors'
import type { ModerationGroupRecord } from '../../../types/review-moderation'
import { createModerationNotifier } from '../../fixtures/review'
import {
  brokerModerationReview,
  createModerationRepository,
  moderationDetail,
  moderationGroup,
  moderationReview,
  storedDispute,
  storedReply,
} from '../../fixtures/review-moderation'

const decidedAt = new Date('2026-12-20T15:00:00.000Z')
const since = new Date('2026-12-10T12:00:00.000Z')

function decide(
  group: ModerationGroupRecord | null = moderationGroup(moderationReview()),
  overrides: Parameters<typeof createModerationRepository>[1] = {},
) {
  const repository = createModerationRepository(group, overrides)
  const notifier = createModerationNotifier()
  const useCase = new DecideReviewModerationUseCase(repository, notifier, () => decidedAt)
  return { repository, notifier, useCase }
}

describe('ListReviewModerationQueueUseCase', () => {
  it('lists the queue with the reasons and the excerpt of each review', async () => {
    const repository = createModerationRepository(null, {
      listQueue: vi.fn().mockResolvedValue({
        items: [{ group: moderationGroup(moderationReview({ comment: 'a'.repeat(200) })), since }],
        total: 1,
      }),
    })
    const query = { status: 'pending' as const, page: 1, pageSize: 20 }

    const page = await new ListReviewModerationQueueUseCase(repository).execute(query)

    expect(repository.listQueue).toHaveBeenCalledWith(query)
    expect(page).toMatchObject({ total: 1, page: 1, pageSize: 20 })
    expect(page.items[0]).toMatchObject({
      reviewId: 'review-1',
      tenantName: 'Morada Prime',
      score: 2,
      reasons: [{ kind: 'FILTER', flags: ['PHONE'] }],
      since,
      lastDecision: null,
    })
    expect(page.items[0].excerpt).toHaveLength(161)
  })

  it('shows the visit as one row with both subjects and the merged reasons', async () => {
    const group = moderationGroup(
      moderationReview({ moderationStatus: 'APPROVED', dispute: storedDispute() }),
      brokerModerationReview({
        moderationStatus: 'APPROVED',
        dispute: storedDispute({ reason: 'OFFENSIVE' }),
        reply: storedReply({ moderationStatus: 'PENDING', contentFlags: ['EMAIL'] }),
      }),
    )
    const repository = createModerationRepository(null, {
      listQueue: vi.fn().mockResolvedValue({ items: [{ group, since }], total: 1 }),
    })

    const page = await new ListReviewModerationQueueUseCase(repository).execute({
      status: 'pending',
      page: 1,
      pageSize: 20,
    })

    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({
      reviewId: 'review-1',
      subjectType: 'AGENCY',
      subjectName: 'Morada Prime · Rui Corretor',
      subjects: [
        { reviewId: 'review-1', subjectType: 'AGENCY', subjectName: 'Morada Prime' },
        { reviewId: 'review-2', subjectType: 'BROKER', subjectName: 'Rui Corretor' },
      ],
      reasons: [
        { kind: 'REPLY_FILTER', flags: ['EMAIL'] },
        { kind: 'DISPUTE', reason: 'OFFENSIVE' },
        { kind: 'DISPUTE', reason: 'FAKE' },
      ],
    })
  })

  it('leaves out a pending reply of a review whose comment is hidden', async () => {
    const group = moderationGroup(
      moderationReview({
        moderationStatus: 'COMMENT_HIDDEN',
        reply: storedReply({ moderationStatus: 'PENDING', contentFlags: ['PHONE'] }),
      }),
    )
    const repository = createModerationRepository(null, {
      listQueue: vi.fn().mockResolvedValue({ items: [{ group, since }], total: 1 }),
    })

    const page = await new ListReviewModerationQueueUseCase(repository).execute({
      status: 'pending',
      page: 1,
      pageSize: 20,
    })

    expect(page.items[0].reasons).toEqual([])
  })
})

describe('GetReviewModerationSummaryUseCase', () => {
  it('returns how many reviews wait for a decision', async () => {
    const repository = createModerationRepository(null, {
      countPending: vi.fn().mockResolvedValue(3),
    })

    await expect(new GetReviewModerationSummaryUseCase(repository).execute()).resolves.toEqual({
      pending: 3,
    })
  })
})

describe('GetReviewModerationDetailUseCase', () => {
  it('shows the author, the source and the allowed actions', async () => {
    const repository = createModerationRepository(null, {
      findDetail: vi.fn().mockResolvedValue(moderationGroup(moderationDetail())),
    })

    const detail = await new GetReviewModerationDetailUseCase(repository).execute('review-1')

    expect(repository.findDetail).toHaveBeenCalledWith('review-1')
    expect(detail).toMatchObject({
      authorName: 'Lia Souza',
      source: { type: 'VISIT', label: 'Apto 12', status: 'COMPLETED' },
      allowedActions: ['APPROVE', 'HIDE_COMMENT', 'REMOVE'],
      pendingReports: 0,
    })
  })

  it('lists the reply, dispute and reports of each review of the visit', async () => {
    const dispute = storedDispute({ reason: 'OFFENSIVE' })
    const reply = storedReply({ moderationStatus: 'PENDING', contentFlags: ['PHONE'] })
    const repository = createModerationRepository(null, {
      findDetail: vi
        .fn()
        .mockResolvedValue(
          moderationGroup(
            moderationDetail({ moderationStatus: 'APPROVED' }),
            brokerModerationReview({ moderationStatus: 'APPROVED', dispute, reply }),
          ),
        ),
    })

    const detail = await new GetReviewModerationDetailUseCase(repository).execute('review-2')

    expect(detail.reviewId).toBe('review-1')
    expect(detail.dispute).toBeNull()
    expect(detail.allowedActions).toEqual(['KEEP', 'HIDE_COMMENT', 'REMOVE'])
    expect(detail.group).toEqual([
      expect.objectContaining({
        reviewId: 'review-1',
        subjectType: 'AGENCY',
        reply: null,
        dispute: null,
        allowedActions: [],
      }),
      expect.objectContaining({
        reviewId: 'review-2',
        subjectType: 'BROKER',
        subjectName: 'Rui Corretor',
        reply,
        dispute: expect.objectContaining({ reason: 'OFFENSIVE', outcome: null }),
        allowedActions: ['APPROVE_REPLY', 'REMOVE_REPLY'],
      }),
    ])
  })

  it('answers 404 for a review that does not exist', async () => {
    const repository = createModerationRepository()

    await expect(
      new GetReviewModerationDetailUseCase(repository).execute('missing'),
    ).rejects.toBeInstanceOf(ReviewNotFoundError)
  })
})

describe('DecideReviewModerationUseCase', () => {
  const input = {
    moderatorId: 'admin-1',
    reviewId: 'review-1',
    action: 'APPROVE' as const,
    reason: 'NO_VIOLATION' as const,
    note: '  conferido  ',
  }

  it('applies the decision guarded by the state that was read and warns subject and author', async () => {
    const review = moderationReview({ invitationId: null })
    const { repository, notifier, useCase } = decide(moderationGroup(review))

    const result = await useCase.execute(input)

    expect(repository.applyDecision).toHaveBeenCalledWith({
      targetId: 'review-1',
      tenantId: 'tenant-1',
      moderatorId: 'admin-1',
      action: 'APPROVE',
      reason: 'NO_VIOLATION',
      note: 'conferido',
      changes: [
        {
          reviewId: 'review-1',
          previousStatus: 'PENDING',
          previousUpdatedAt: review.updatedAt,
          previousReplyUpdatedAt: null,
          reviewStatus: 'APPROVED',
          replyStatus: null,
          disputeOutcome: null,
          resolvedReportIds: [],
          receivedNoticeAt: decidedAt,
        },
      ],
      decidedAt,
    })
    expect(result.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-1', score: 2 })
    expect(notifier.reviewModerated).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'published',
    })
    expect(notifier.disputeDecided).not.toHaveBeenCalled()
  })

  it('approves the whole visit at once and warns each subject and the author once', async () => {
    const agency = moderationReview()
    const broker = brokerModerationReview()
    const { repository, notifier, useCase } = decide(moderationGroup(agency, broker))

    const result = await useCase.execute(input)

    const command = vi.mocked(repository.applyDecision).mock.calls[0][0]
    expect(command.targetId).toBe('review-1')
    expect(command.changes).toEqual([
      expect.objectContaining({
        reviewId: 'review-1',
        previousStatus: 'PENDING',
        reviewStatus: 'APPROVED',
        receivedNoticeAt: decidedAt,
      }),
      expect.objectContaining({
        reviewId: 'review-2',
        previousStatus: 'PENDING',
        reviewStatus: 'APPROVED',
        receivedNoticeAt: decidedAt,
      }),
    ])
    expect(result.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewReceived).toHaveBeenCalledTimes(2)
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-1', score: 2 })
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-2', score: 2 })
    expect(notifier.reviewModerated).toHaveBeenCalledTimes(1)
    expect(notifier.reviewModerated).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'published',
    })
  })

  it('does not warn again a subject that was already warned about the review', async () => {
    const noticedAt = new Date('2026-12-10T12:00:00.000Z')
    const { repository, notifier, useCase } = decide(
      moderationGroup(moderationReview({ receivedNoticeAt: noticedAt })),
    )

    await useCase.execute(input)

    expect(
      vi.mocked(repository.applyDecision).mock.calls[0][0].changes[0].receivedNoticeAt,
    ).toBeNull()
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
    expect(notifier.reviewModerated).toHaveBeenCalledTimes(1)
  })

  it('removing the visit closes the dispute of each review and drops the pending reply', async () => {
    const { repository, notifier, useCase } = decide(
      moderationGroup(
        moderationReview({ moderationStatus: 'APPROVED', dispute: storedDispute() }),
        brokerModerationReview({
          moderationStatus: 'APPROVED',
          dispute: storedDispute({ reason: 'OFFENSIVE' }),
          reply: storedReply({ moderationStatus: 'PENDING' }),
        }),
      ),
    )

    const result = await useCase.execute({ ...input, action: 'REMOVE', reason: 'FAKE' })

    expect(vi.mocked(repository.applyDecision).mock.calls[0][0].changes).toEqual([
      expect.objectContaining({
        reviewId: 'review-1',
        reviewStatus: 'REMOVED',
        replyStatus: null,
        disputeOutcome: 'ACCEPTED',
        resolvedReportIds: [],
      }),
      expect.objectContaining({
        reviewId: 'review-2',
        reviewStatus: 'REMOVED',
        replyStatus: 'REMOVED',
        disputeOutcome: 'ACCEPTED',
        resolvedReportIds: [],
      }),
    ])
    expect(result.moderationStatus).toBe('REMOVED')
    expect(notifier.reviewModerated).toHaveBeenCalledTimes(1)
    expect(notifier.disputeDecided).toHaveBeenCalledTimes(2)
    expect(notifier.disputeDecided).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'ACCEPTED',
    })
    expect(notifier.disputeDecided).toHaveBeenCalledWith({
      reviewId: 'review-2',
      outcome: 'ACCEPTED',
    })
  })

  it('keeping the visit keeps the status of each review and rejects every open dispute', async () => {
    const { repository, notifier, useCase } = decide(
      moderationGroup(
        moderationReview({ moderationStatus: 'APPROVED' }),
        brokerModerationReview({ moderationStatus: 'COMMENT_HIDDEN', dispute: storedDispute() }),
      ),
    )

    await useCase.execute({ ...input, action: 'KEEP' })

    expect(vi.mocked(repository.applyDecision).mock.calls[0][0].changes).toEqual([
      expect.objectContaining({
        reviewId: 'review-1',
        reviewStatus: 'APPROVED',
        disputeOutcome: null,
      }),
      expect.objectContaining({
        reviewId: 'review-2',
        reviewStatus: 'COMMENT_HIDDEN',
        disputeOutcome: 'REJECTED',
      }),
    ])
    expect(notifier.reviewModerated).not.toHaveBeenCalled()
    expect(notifier.disputeDecided).toHaveBeenCalledTimes(1)
    expect(notifier.disputeDecided).toHaveBeenCalledWith({
      reviewId: 'review-2',
      outcome: 'REJECTED',
    })
  })

  it('a reply decision only touches the review that owns the reply', async () => {
    const reply = storedReply({ moderationStatus: 'PENDING' })
    const { repository, notifier, useCase } = decide(
      moderationGroup(
        moderationReview({ moderationStatus: 'APPROVED' }),
        brokerModerationReview({ moderationStatus: 'APPROVED', reply }),
      ),
    )

    await useCase.execute({
      ...input,
      reviewId: 'review-2',
      action: 'REMOVE_REPLY',
      reason: 'OFFENSIVE',
    })

    const command = vi.mocked(repository.applyDecision).mock.calls[0][0]
    expect(command.targetId).toBe('review-2')
    expect(command.changes).toEqual([
      expect.objectContaining({
        reviewId: 'review-2',
        reviewStatus: null,
        replyStatus: 'REMOVED',
        previousReplyUpdatedAt: reply.updatedAt,
        resolvedReportIds: [],
      }),
    ])
    expect(notifier.reviewModerated).not.toHaveBeenCalled()
  })

  it('refuses to act on the pending reply of a review whose comment is hidden', async () => {
    const { repository, useCase } = decide(
      moderationGroup(
        moderationReview({
          moderationStatus: 'COMMENT_HIDDEN',
          reply: storedReply({ moderationStatus: 'PENDING' }),
        }),
      ),
    )

    await expect(
      useCase.execute({ ...input, action: 'APPROVE_REPLY', reason: 'NO_VIOLATION' }),
    ).rejects.toBeInstanceOf(ReviewNothingToModerateError)
    expect(repository.applyDecision).not.toHaveBeenCalled()
  })

  it('closes the dispute as accepted when the review is removed', async () => {
    const { repository, notifier, useCase } = decide(
      moderationGroup(moderationReview({ moderationStatus: 'APPROVED', dispute: storedDispute() })),
    )

    const result = await useCase.execute({ ...input, action: 'REMOVE', reason: 'FAKE' })

    expect(repository.applyDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: [
          expect.objectContaining({
            previousStatus: 'APPROVED',
            reviewStatus: 'REMOVED',
            disputeOutcome: 'ACCEPTED',
          }),
        ],
      }),
    )
    expect(result.moderationStatus).toBe('REMOVED')
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
    expect(notifier.reviewModerated).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'removed',
    })
    expect(notifier.disputeDecided).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'ACCEPTED',
    })
  })

  it('keeping a disputed review rejects the dispute and does not warn the author', async () => {
    const { notifier, useCase } = decide(
      moderationGroup(moderationReview({ moderationStatus: 'APPROVED', dispute: storedDispute() })),
    )

    const result = await useCase.execute({ ...input, action: 'KEEP', reason: 'NO_VIOLATION' })

    expect(result.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewModerated).not.toHaveBeenCalled()
    expect(notifier.disputeDecided).toHaveBeenCalledWith({
      reviewId: 'review-1',
      outcome: 'REJECTED',
    })
  })

  it('approving only the reply keeps the review status and warns nobody', async () => {
    const reply = {
      body: 'Me chama no zap',
      contentFlags: ['PHONE' as const],
      moderationStatus: 'PENDING' as const,
      updatedAt: new Date('2026-12-11T12:00:00.000Z'),
    }
    const { repository, notifier, useCase } = decide(
      moderationGroup(moderationReview({ moderationStatus: 'APPROVED', reply })),
    )

    const result = await useCase.execute({
      ...input,
      action: 'APPROVE_REPLY',
      reason: 'NO_VIOLATION',
    })

    expect(repository.applyDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: [
          expect.objectContaining({
            previousReplyUpdatedAt: reply.updatedAt,
            reviewStatus: null,
            replyStatus: 'APPROVED',
            disputeOutcome: null,
            resolvedReportIds: [],
          }),
        ],
      }),
    )
    expect(result.moderationStatus).toBe('APPROVED')
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
    expect(notifier.reviewModerated).not.toHaveBeenCalled()
  })

  it('refuses an action that the current state does not allow without writing', async () => {
    const { repository, useCase } = decide(
      moderationGroup(moderationReview({ moderationStatus: 'APPROVED' })),
    )

    await expect(useCase.execute({ ...input, action: 'KEEP' })).rejects.toBeInstanceOf(
      ReviewNothingToModerateError,
    )
    expect(repository.applyDecision).not.toHaveBeenCalled()
  })

  it('answers 404 for a review out of moderation', async () => {
    const { useCase } = decide(null)

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewNotFoundError)
  })

  it('a second moderator gets 409 and nobody is warned twice', async () => {
    const { notifier, useCase } = decide(moderationGroup(moderationReview()), {
      applyDecision: vi.fn().mockRejectedValue(new ReviewModerationConflictError()),
    })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewModerationConflictError)
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
    expect(notifier.reviewModerated).not.toHaveBeenCalled()
  })
})
