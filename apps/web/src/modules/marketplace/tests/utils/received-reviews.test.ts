import { describe, expect, it } from 'vitest'

import { receivedReviewStatuses, receivedReviewsUrlQuery } from '../../utils/received-reviews'
import { nextReviewPage } from '../../utils/review-comments'
import {
  publicReviewCommentsPageFixture,
  receivedReviewFixture,
  receivedReviewReplyFixture,
} from '../fixtures/review-moderation'

const dispute = {
  reason: 'OFFENSIVE' as const,
  details: 'O comentário xinga a nossa equipe.',
  createdAt: '2026-12-22T15:00:00.000Z',
  decidedAt: null,
  outcome: null,
}

describe('receivedReviewStatuses', () => {
  it('shows a published review when nothing else happened to it', () => {
    expect(receivedReviewStatuses(receivedReviewFixture())).toEqual(['published'])
  })

  it('tells the subject when an old comment is visible only to them', () => {
    expect(receivedReviewStatuses(receivedReviewFixture({ commentPublic: false }))).toEqual([
      'privateComment',
    ])
    expect(
      receivedReviewStatuses(receivedReviewFixture({ commentPublic: false, comment: null })),
    ).toEqual(['published'])
  })

  it('says the comment was hidden on request when the dispute was accepted, without repeating it', () => {
    expect(
      receivedReviewStatuses(
        receivedReviewFixture({
          commentHidden: true,
          comment: null,
          dispute: { ...dispute, decidedAt: '2026-12-23T12:00:00.000Z', outcome: 'ACCEPTED' },
        }),
      ),
    ).toEqual(['commentHiddenOnRequest'])
    expect(
      receivedReviewStatuses(
        receivedReviewFixture({
          commentHidden: true,
          comment: null,
          dispute: { ...dispute, decidedAt: '2026-12-23T12:00:00.000Z', outcome: 'REJECTED' },
        }),
      ),
    ).toEqual(['commentHidden', 'disputeRejected'])
  })

  it('puts the moderation of the comment, the dispute and the reply side by side', () => {
    expect(
      receivedReviewStatuses(
        receivedReviewFixture({
          commentHidden: true,
          comment: null,
          dispute: { ...dispute, decidedAt: '2026-12-23T12:00:00.000Z', outcome: 'ACCEPTED' },
          reply: receivedReviewReplyFixture({ moderationStatus: 'REMOVED' }),
        }),
      ),
    ).toEqual(['commentHiddenOnRequest', 'replyRemoved'])
  })

  it.each([
    [{ ...dispute }, 'disputePending'],
    [{ ...dispute, decidedAt: '2026-12-23T12:00:00.000Z', outcome: 'REJECTED' }, 'disputeRejected'],
  ] as const)('labels the dispute %#', (value, status) => {
    expect(receivedReviewStatuses(receivedReviewFixture({ dispute: value }))).toEqual([status])
  })

  it.each([
    ['APPROVED', 'replied'],
    ['PENDING', 'replyPending'],
  ] as const)('labels a %s reply', (moderationStatus, status) => {
    expect(
      receivedReviewStatuses(
        receivedReviewFixture({ reply: receivedReviewReplyFixture({ moderationStatus }) }),
      ),
    ).toEqual([status])
  })
})

describe('receivedReviewsUrlQuery', () => {
  it('keeps the other params of the editor and leaves the defaults out of the URL', () => {
    const current = new URLSearchParams('tab=brand&reviews=disputed&reviewsPage=3')

    expect(receivedReviewsUrlQuery(current, { filter: 'all', page: 1 })).toEqual({ tab: 'brand' })
    expect(receivedReviewsUrlQuery(current, { filter: 'unanswered', page: 2 })).toEqual({
      tab: 'brand',
      reviews: 'unanswered',
      reviewsPage: '2',
    })
  })
})

describe('pagination helpers', () => {
  it('asks for the next public page only while comments are left', () => {
    expect(nextReviewPage(publicReviewCommentsPageFixture([], { total: 6 }))).toBe(2)
    expect(nextReviewPage(publicReviewCommentsPageFixture([], { page: 2, total: 6 }))).toBe(
      undefined,
    )
  })
})
