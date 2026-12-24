import { AxiosError, AxiosHeaders } from 'axios'

import type { ApiErrorCode } from '@shared/types/api-error'

import type { ReceivedReview, ReceivedReviewReply } from '../../types/received-reviews'
import type { PublicReviewComment, PublicReviewCommentsPage } from '../../types/review-comments'

export const reviewFixtureNow = new Date('2026-12-23T15:00:00.000Z')

export function publicReviewCommentFixture(
  overrides: Partial<PublicReviewComment> = {},
): PublicReviewComment {
  return {
    id: 'review-1',
    reviewerType: 'RENTER',
    sourceType: 'CONTRACT',
    score: 5,
    comment: 'Atendimento atencioso do começo ao fim.',
    createdAt: '2026-12-20T15:00:00.000Z',
    edited: false,
    reply: null,
    ...overrides,
  }
}

export function publicReviewCommentsPageFixture(
  items: PublicReviewComment[],
  overrides: Partial<PublicReviewCommentsPage> = {},
): PublicReviewCommentsPage {
  return { items, page: 1, pageSize: 5, total: items.length, ...overrides }
}

export function receivedReviewReplyFixture(
  overrides: Partial<ReceivedReviewReply> = {},
): ReceivedReviewReply {
  return {
    body: 'Obrigado pelo retorno!',
    moderationStatus: 'APPROVED',
    createdAt: '2026-12-21T15:00:00.000Z',
    updatedAt: '2026-12-21T15:00:00.000Z',
    editableUntil: '2026-12-28T03:00:00.000Z',
    ...overrides,
  }
}

export function receivedReviewFixture(overrides: Partial<ReceivedReview> = {}): ReceivedReview {
  return {
    id: 'review-1',
    subjectType: 'AGENCY',
    subjectName: 'Morada Prime',
    reviewerType: 'RENTER',
    sourceType: 'CONTRACT',
    score: 2,
    comment: 'Demoraram para consertar o chuveiro.',
    commentHidden: false,
    commentPublic: true,
    createdAt: '2026-12-20T15:00:00.000Z',
    reply: null,
    dispute: null,
    permissions: { reply: true, editReply: false, dispute: true },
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
