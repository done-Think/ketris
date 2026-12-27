import { describe, expect, it } from 'vitest'

import {
  defaultModerationReason,
  isReviewModerationCriterion,
  reviewModerationChoices,
  reviewModerationMembers,
  reviewModerationQueueSubjects,
  reviewModerationQueueDate,
} from '../../utils/review-moderation'
import {
  moderationDetailFixture,
  moderationMemberFixture,
  moderationQueueItemFixture,
} from '../fixtures/review-moderation'

describe('review moderation helpers', () => {
  it('fills the reason only when the action has a single one', () => {
    expect(defaultModerationReason('APPROVE')).toBe('NO_VIOLATION')
    expect(defaultModerationReason('KEEP')).toBe('NO_VIOLATION')
    expect(defaultModerationReason('REMOVE')).toBeNull()
  })

  it('dates a pending item by its arrival and a decided one by the last decision', () => {
    const item = moderationQueueItemFixture({
      lastDecision: {
        id: 'decision-1',
        action: 'HIDE_COMMENT',
        reason: 'PERSONAL_DATA',
        note: null,
        moderatorName: 'Ana',
        previousStatus: 'PENDING',
        createdAt: '2026-12-23T14:00:00.000Z',
      },
    })

    expect(reviewModerationQueueDate(item, 'pending')).toBe('2026-12-23T13:00:00.000Z')
    expect(reviewModerationQueueDate(item, 'decided')).toBe('2026-12-23T14:00:00.000Z')
  })

  it('recognizes the known criteria', () => {
    expect(isReviewModerationCriterion('MAINTENANCE_SPEED')).toBe(true)
    expect(isReviewModerationCriterion('UNKNOWN')).toBe(false)
  })

  it('offers the group actions once and the reply actions per profile', () => {
    const detail = moderationDetailFixture({
      allowedActions: ['APPROVE', 'REMOVE', 'APPROVE_REPLY'],
      group: [
        moderationMemberFixture({ allowedActions: ['APPROVE_REPLY'] }),
        moderationMemberFixture({
          reviewId: 'review-2',
          subjectType: 'BROKER',
          subjectName: 'Rafael Lima',
          allowedActions: ['APPROVE_REPLY', 'REMOVE_REPLY'],
        }),
      ],
    })

    expect(reviewModerationChoices(detail).map(({ key, reviewId }) => [key, reviewId])).toEqual([
      ['APPROVE', 'review-1'],
      ['REMOVE', 'review-1'],
      ['review-1:APPROVE_REPLY', 'review-1'],
      ['review-2:APPROVE_REPLY', 'review-2'],
      ['review-2:REMOVE_REPLY', 'review-2'],
    ])
  })

  it('treats a review without group as a group of one', () => {
    const detail = moderationDetailFixture({ group: [], allowedActions: ['KEEP', 'REMOVE_REPLY'] })

    expect(reviewModerationMembers(detail)).toEqual([
      expect.objectContaining({ reviewId: 'review-1', allowedActions: ['REMOVE_REPLY'] }),
    ])
    expect(reviewModerationChoices(detail).map(({ key }) => key)).toEqual([
      'KEEP',
      'review-1:REMOVE_REPLY',
    ])
  })

  it('falls back to the main review when the queue item has no subjects', () => {
    expect(reviewModerationQueueSubjects(moderationQueueItemFixture({ subjects: [] }))).toEqual([
      { reviewId: 'review-1', subjectType: 'AGENCY', subjectName: 'Morada Prime' },
    ])
  })
})
