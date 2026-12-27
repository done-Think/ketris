import { AxiosError, AxiosHeaders } from 'axios'

import type { ApiErrorCode } from '@shared/types/api-error'

import type {
  ReviewModerationDetail,
  ReviewModerationGroupMember,
  ReviewModerationQueueItem,
  ReviewModerationQueuePage,
} from '../../types/review-moderation'

export const moderationFixtureNow = new Date('2026-12-23T15:00:00.000Z')

export function moderationQueueItemFixture(
  overrides: Partial<ReviewModerationQueueItem> = {},
): ReviewModerationQueueItem {
  return {
    reviewId: 'review-1',
    tenantName: 'Morada Prime',
    subjectType: 'AGENCY',
    subjectName: 'Morada Prime',
    reviewerType: 'RENTER',
    score: 1,
    excerpt: 'Liga pra mim 11 98765-4321',
    reasons: [{ kind: 'FILTER', flags: ['PHONE'] }],
    subjects: [{ reviewId: 'review-1', subjectType: 'AGENCY', subjectName: 'Morada Prime' }],
    since: '2026-12-23T13:00:00.000Z',
    moderationStatus: 'PENDING',
    lastDecision: null,
    ...overrides,
  }
}

export function moderationQueuePageFixture(
  items: ReviewModerationQueueItem[],
  overrides: Partial<ReviewModerationQueuePage> = {},
): ReviewModerationQueuePage {
  return { items, page: 1, pageSize: 10, total: items.length, ...overrides }
}

export function moderationMemberFixture(
  overrides: Partial<ReviewModerationGroupMember> = {},
): ReviewModerationGroupMember {
  return {
    reviewId: 'review-1',
    subjectType: 'AGENCY',
    subjectName: 'Morada Prime',
    moderationStatus: 'PENDING',
    reply: null,
    dispute: null,
    reports: [],
    pendingReports: 0,
    decisions: [],
    allowedActions: [],
    ...overrides,
  }
}

export function moderationDetailFixture(
  overrides: Partial<ReviewModerationDetail> = {},
): ReviewModerationDetail {
  return {
    reviewId: 'review-1',
    tenantName: 'Morada Prime',
    subjectType: 'AGENCY',
    subjectName: 'Morada Prime',
    reviewerType: 'VISITOR',
    authorName: 'Lia Souza',
    score: 1,
    scores: [
      { criterion: 'OVERALL', score: 1 },
      { criterion: 'SERVICE', score: 2 },
    ],
    comment: 'Liga pra mim 11 98765-4321',
    commentVisibility: 'PUBLIC',
    contentFlags: ['PHONE'],
    createdAt: '2026-12-23T13:00:00.000Z',
    updatedAt: '2026-12-23T13:00:00.000Z',
    moderationStatus: 'PENDING',
    allowedActions: ['APPROVE', 'HIDE_COMMENT', 'REMOVE'],
    source: {
      type: 'VISIT',
      occurredAt: '2026-12-20T13:00:00.000Z',
      label: 'Apto 12',
      status: 'COMPLETED',
    },
    dispute: null,
    reply: null,
    reports: [],
    pendingReports: 0,
    decisions: [],
    group: [
      moderationMemberFixture(),
      moderationMemberFixture({
        reviewId: 'review-2',
        subjectType: 'BROKER',
        subjectName: 'Rafael Lima',
      }),
    ],
    ...overrides,
  }
}

export function apiErrorFixture(status: number, code: ApiErrorCode) {
  return new AxiosError('request failed', String(status), undefined, undefined, {
    status,
    statusText: 'Error',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { code, message: code } },
  })
}
