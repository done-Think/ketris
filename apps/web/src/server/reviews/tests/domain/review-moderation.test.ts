import { describe, expect, it } from 'vitest'

import { ReviewNothingToModerateError } from '../../domain/errors'
import {
  REVIEW_MODERATION_EXCERPT_LENGTH,
  allowedModerationActions,
  groupModerationReports,
  moderationExcerpt,
  moderationPlan,
  moderationQueueReasons,
  moderationStateOf,
  moderationTransition,
} from '../../domain/review-moderation'
import type { ModerationState } from '../../types/review-moderation'
import {
  brokerModerationReview,
  moderationGroup,
  moderationReview,
  storedDispute,
  storedReply,
} from '../fixtures/review-moderation'

const decidedAt = new Date('2026-12-20T15:00:00.000Z')

const state = (overrides: Partial<ModerationState> = {}): ModerationState => ({
  moderationStatus: 'APPROVED',
  hasComment: true,
  replyStatus: null,
  openDispute: false,
  pendingReports: 0,
  ...overrides,
})

describe('review moderation actions', () => {
  it('a held review can be approved, have the comment hidden or be removed', () => {
    expect(allowedModerationActions(state({ moderationStatus: 'PENDING' }))).toEqual([
      'APPROVE',
      'HIDE_COMMENT',
      'REMOVE',
    ])
    expect(
      allowedModerationActions(state({ moderationStatus: 'PENDING', hasComment: false })),
    ).toEqual(['APPROVE', 'REMOVE'])
  })

  it('a published review is decided only when there is a dispute or an open report', () => {
    expect(allowedModerationActions(state())).toEqual([])
    expect(allowedModerationActions(state({ openDispute: true }))).toEqual([
      'KEEP',
      'HIDE_COMMENT',
      'REMOVE',
    ])
    expect(allowedModerationActions(state({ pendingReports: 1 }))).toEqual([
      'KEEP',
      'HIDE_COMMENT',
      'REMOVE',
    ])
    expect(
      allowedModerationActions(state({ moderationStatus: 'COMMENT_HIDDEN', openDispute: true })),
    ).toEqual(['KEEP', 'REMOVE'])
  })

  it('a held reply is decided apart, only while the review is approved', () => {
    expect(allowedModerationActions(state({ replyStatus: 'PENDING' }))).toEqual([
      'APPROVE_REPLY',
      'REMOVE_REPLY',
    ])
    expect(
      allowedModerationActions(
        state({ moderationStatus: 'REMOVED', replyStatus: 'PENDING', openDispute: true }),
      ),
    ).toEqual([])
    expect(
      allowedModerationActions(
        state({ moderationStatus: 'COMMENT_HIDDEN', replyStatus: 'PENDING', openDispute: true }),
      ),
    ).toEqual(['KEEP', 'REMOVE'])
  })

  it('refuses an action that does not fit the current state', () => {
    expect(() => moderationTransition(state(), 'KEEP')).toThrow(ReviewNothingToModerateError)
    expect(() => moderationTransition(state({ openDispute: true }), 'APPROVE')).toThrow(
      ReviewNothingToModerateError,
    )
    expect(() => moderationTransition(state({ moderationStatus: 'PENDING' }), 'KEEP')).toThrow(
      ReviewNothingToModerateError,
    )
    expect(() => moderationTransition(state(), 'APPROVE_REPLY')).toThrow(
      ReviewNothingToModerateError,
    )
  })
})

describe('review moderation transitions', () => {
  it('approving a held review publishes it and rejects an open dispute', () => {
    expect(
      moderationTransition(state({ moderationStatus: 'PENDING', openDispute: true }), 'APPROVE'),
    ).toEqual({
      reviewStatus: 'APPROVED',
      replyStatus: null,
      disputeOutcome: 'REJECTED',
    })
  })

  it('keeping the review rejects the dispute and closes the reports without changing it', () => {
    expect(
      moderationTransition(
        state({ moderationStatus: 'COMMENT_HIDDEN', openDispute: true, pendingReports: 2 }),
        'KEEP',
      ),
    ).toEqual({
      reviewStatus: 'COMMENT_HIDDEN',
      replyStatus: null,
      disputeOutcome: 'REJECTED',
    })
  })

  it('hiding the comment or removing accepts the dispute', () => {
    expect(moderationTransition(state({ openDispute: true }), 'HIDE_COMMENT')).toMatchObject({
      reviewStatus: 'COMMENT_HIDDEN',
      disputeOutcome: 'ACCEPTED',
    })
    expect(moderationTransition(state({ openDispute: true }), 'REMOVE')).toMatchObject({
      reviewStatus: 'REMOVED',
      disputeOutcome: 'ACCEPTED',
    })
  })

  it('deciding the reply never touches the review, the dispute or the reports', () => {
    const withReply = state({ replyStatus: 'PENDING', openDispute: true, pendingReports: 1 })

    expect(moderationTransition(withReply, 'APPROVE_REPLY')).toEqual({
      reviewStatus: null,
      replyStatus: 'APPROVED',
      disputeOutcome: null,
    })
    expect(moderationTransition(withReply, 'REMOVE_REPLY')).toMatchObject({
      replyStatus: 'REMOVED',
    })
  })
})

describe('review moderation plan', () => {
  it('a review decision applies to every review of the visit with its own state', () => {
    const agency = moderationReview()
    const broker = brokerModerationReview({ updatedAt: new Date('2026-12-10T13:00:00.000Z') })

    expect(
      moderationPlan(moderationGroup(agency, broker), 'review-1', 'APPROVE', decidedAt),
    ).toEqual({
      targetId: 'review-1',
      changes: [
        {
          reviewId: 'review-1',
          previousStatus: 'PENDING',
          previousUpdatedAt: agency.updatedAt,
          previousReplyUpdatedAt: null,
          reviewStatus: 'APPROVED',
          replyStatus: null,
          disputeOutcome: null,
          resolvedReportIds: [],
          receivedNoticeAt: decidedAt,
        },
        {
          reviewId: 'review-2',
          previousStatus: 'PENDING',
          previousUpdatedAt: broker.updatedAt,
          previousReplyUpdatedAt: null,
          reviewStatus: 'APPROVED',
          replyStatus: null,
          disputeOutcome: null,
          resolvedReportIds: [],
          receivedNoticeAt: decidedAt,
        },
      ],
      authorOutcome: 'published',
      resultStatus: 'APPROVED',
    })
  })

  it('the subject is warned only the first time the review counts for it', () => {
    const noticedAt = new Date('2026-12-10T12:00:00.000Z')
    const group = moderationGroup(
      moderationReview({ receivedNoticeAt: noticedAt }),
      brokerModerationReview(),
    )

    const [agency, broker] = moderationPlan(group, 'review-1', 'HIDE_COMMENT', decidedAt).changes

    expect(agency.receivedNoticeAt).toBeNull()
    expect(broker.receivedNoticeAt).toEqual(decidedAt)
    expect(
      moderationPlan(group, 'review-1', 'REMOVE', decidedAt).changes.map(
        ({ receivedNoticeAt }) => receivedNoticeAt,
      ),
    ).toEqual([null, null])
  })

  it('tells the author once about the visit and never about a reply decision', () => {
    const group = moderationGroup(
      moderationReview({ moderationStatus: 'APPROVED', dispute: storedDispute() }),
      brokerModerationReview({
        moderationStatus: 'APPROVED',
        reply: storedReply({ moderationStatus: 'PENDING' }),
      }),
    )

    expect(moderationPlan(group, 'review-1', 'REMOVE', decidedAt).authorOutcome).toBe('removed')
    expect(moderationPlan(group, 'review-1', 'HIDE_COMMENT', decidedAt).authorOutcome).toBe(
      'commentHidden',
    )
    expect(moderationPlan(group, 'review-1', 'KEEP', decidedAt).authorOutcome).toBeNull()
    expect(moderationPlan(group, 'review-2', 'APPROVE_REPLY', decidedAt)).toMatchObject({
      targetId: 'review-2',
      authorOutcome: null,
      changes: [{ reviewId: 'review-2', reviewStatus: null, replyStatus: 'APPROVED' }],
    })
  })

  it('hiding or removing the review also drops the reply still waiting for moderation', () => {
    const group = moderationGroup(
      moderationReview({
        moderationStatus: 'APPROVED',
        dispute: storedDispute(),
        reply: storedReply({ moderationStatus: 'PENDING' }),
      }),
    )

    expect(moderationPlan(group, 'review-1', 'HIDE_COMMENT', decidedAt).changes[0]).toMatchObject({
      reviewStatus: 'COMMENT_HIDDEN',
      replyStatus: 'REMOVED',
      disputeOutcome: 'ACCEPTED',
    })
    expect(moderationPlan(group, 'review-1', 'KEEP', decidedAt).changes[0]).toMatchObject({
      reviewStatus: 'APPROVED',
      replyStatus: null,
      disputeOutcome: 'REJECTED',
    })
  })

  it('an open dispute or report on any review of the visit opens the decision', () => {
    const group = moderationGroup(
      moderationReview({ moderationStatus: 'APPROVED' }),
      brokerModerationReview({
        moderationStatus: 'APPROVED',
        reports: [{ id: 'report-1', reason: 'OFFENSIVE', details: null, resolvedAt: null }],
      }),
    )

    expect(moderationStateOf(group)).toMatchObject({ openDispute: false, pendingReports: 1 })
    expect(moderationPlan(group, 'review-1', 'KEEP', decidedAt).changes).toHaveLength(2)
  })

  it('a review decision resolves only the open reports that were read', () => {
    const group = moderationGroup(
      moderationReview({
        moderationStatus: 'APPROVED',
        reports: [
          { id: 'report-open', reason: 'OFFENSIVE', details: null, resolvedAt: null },
          { id: 'report-closed', reason: 'FAKE', details: null, resolvedAt: decidedAt },
        ],
      }),
      brokerModerationReview({
        moderationStatus: 'APPROVED',
        reports: [{ id: 'report-broker', reason: 'OFF_TOPIC', details: null, resolvedAt: null }],
        reply: storedReply({ moderationStatus: 'PENDING' }),
      }),
    )

    expect(
      moderationPlan(group, 'review-1', 'KEEP', decidedAt).changes.map(
        ({ resolvedReportIds }) => resolvedReportIds,
      ),
    ).toEqual([['report-open'], ['report-broker']])
    expect(
      moderationPlan(group, 'review-2', 'APPROVE_REPLY', decidedAt).changes[0].resolvedReportIds,
    ).toEqual([])
  })

  it('refuses an action that the state of the visit does not allow', () => {
    const group = moderationGroup(moderationReview({ moderationStatus: 'APPROVED' }))

    expect(() => moderationPlan(group, 'review-1', 'KEEP', decidedAt)).toThrow(
      ReviewNothingToModerateError,
    )
  })
})

describe('review moderation queue', () => {
  it('lists every reason that put the review in the queue', () => {
    const review = moderationReview({
      dispute: storedDispute(),
      reports: [
        { id: 'report-2', reason: 'OFF_TOPIC', details: null, resolvedAt: null },
        { id: 'report-3', reason: 'OFFENSIVE', details: 'Xingou', resolvedAt: null },
        {
          id: 'report-4',
          reason: 'FAKE',
          details: null,
          resolvedAt: new Date('2026-12-11T12:00:00.000Z'),
        },
      ],
    })

    expect(moderationQueueReasons(moderationGroup(review))).toEqual([
      { kind: 'FILTER', flags: ['PHONE'] },
      { kind: 'DISPUTE', reason: 'FAKE' },
      { kind: 'REPORTS', count: 2, reasons: ['OFFENSIVE', 'OFF_TOPIC'] },
    ])
    expect(moderationStateOf(moderationGroup(review))).toEqual({
      moderationStatus: 'PENDING',
      hasComment: true,
      replyStatus: null,
      openDispute: true,
      pendingReports: 2,
    })
  })

  it('a held reply is a reason only while its review is approved', () => {
    const reply = storedReply({ moderationStatus: 'PENDING', contentFlags: ['PHONE'] })

    expect(
      moderationQueueReasons(
        moderationGroup(moderationReview({ moderationStatus: 'APPROVED', reply })),
      ),
    ).toEqual([{ kind: 'REPLY_FILTER', flags: ['PHONE'] }])
    expect(
      moderationQueueReasons(
        moderationGroup(moderationReview({ moderationStatus: 'COMMENT_HIDDEN', reply })),
      ),
    ).toEqual([])
  })

  it('merges the reasons of the reviews of the same visit', () => {
    const group = moderationGroup(
      moderationReview({
        dispute: storedDispute(),
        reports: [{ id: 'report-5', reason: 'OFF_TOPIC', details: null, resolvedAt: null }],
      }),
      brokerModerationReview({
        contentFlags: ['PHONE', 'EMAIL'],
        dispute: storedDispute(),
        reports: [{ id: 'report-6', reason: 'OFFENSIVE', details: null, resolvedAt: null }],
      }),
    )

    expect(moderationQueueReasons(group)).toEqual([
      { kind: 'FILTER', flags: ['PHONE'] },
      { kind: 'DISPUTE', reason: 'FAKE' },
      { kind: 'REPORTS', count: 2, reasons: ['OFFENSIVE', 'OFF_TOPIC'] },
    ])
  })

  it('a decided dispute is no longer a reason', () => {
    const review = moderationReview({
      moderationStatus: 'APPROVED',
      dispute: storedDispute({ outcome: 'REJECTED', decidedAt: new Date() }),
    })

    expect(moderationQueueReasons(moderationGroup(review))).toEqual([])
    expect(moderationStateOf(moderationGroup(review)).openDispute).toBe(false)
  })

  it('groups the reports by reason in a fixed order with their details', () => {
    expect(
      groupModerationReports([
        { id: 'report-7', reason: 'OFF_TOPIC', details: 'Nada a ver', resolvedAt: null },
        { id: 'report-8', reason: 'OFFENSIVE', details: null, resolvedAt: null },
        { id: 'report-9', reason: 'OFF_TOPIC', details: null, resolvedAt: new Date() },
      ]),
    ).toEqual([
      { reason: 'OFFENSIVE', count: 1, details: [] },
      { reason: 'OFF_TOPIC', count: 2, details: ['Nada a ver'] },
    ])
  })

  it('cuts the excerpt at the exact limit and keeps shorter comments whole', () => {
    const exact = 'a'.repeat(REVIEW_MODERATION_EXCERPT_LENGTH)
    const longer = `${exact}b`

    expect(moderationExcerpt(null)).toBeNull()
    expect(moderationExcerpt(exact)).toBe(exact)
    expect(moderationExcerpt(longer)).toBe(`${exact}…`)
  })
})
