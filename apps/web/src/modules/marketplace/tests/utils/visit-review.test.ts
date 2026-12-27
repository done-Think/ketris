import { describe, expect, it } from 'vitest'

import type { InvitationReview } from '../../types/visit-review'
import {
  firstReviewScore,
  lockedByModeration,
  parseInitialScore,
  toInvitationReviewRequest,
} from '../../utils/visit-review'
import { ratingDistributionRows } from '../../utils/review-rating'

const review = {
  criteria: { broker: ['SERVICE'], agency: ['SERVICE'] },
} as Pick<InvitationReview, 'criteria'>

describe('visit review utils', () => {
  it('accepts only a whole score from 1 to 5 from the e-mail link', () => {
    expect(parseInitialScore('4')).toBe(4)
    expect(parseInitialScore('0')).toBeNull()
    expect(parseInitialScore('6')).toBeNull()
    expect(parseInitialScore('4.5')).toBeNull()
    expect(parseInitialScore('abc')).toBeNull()
    expect(parseInitialScore(null)).toBeNull()
  })

  it('builds the request with each criterion and treats a blank comment as none', () => {
    expect(
      toInvitationReviewRequest(review as InvitationReview, {
        broker: 5,
        agency: 3,
        comment: '   ',
      }),
    ).toEqual({
      broker: [{ criterion: 'SERVICE', score: 5 }],
      agency: [{ criterion: 'SERVICE', score: 3 }],
      comment: null,
    })
  })

  it('reads the score already given', () => {
    expect(firstReviewScore([{ criterion: 'SERVICE', score: 4 }])).toBe(4)
    expect(firstReviewScore(null)).toBeNull()
  })

  it('turns the distribution into rows from 5 to 1 stars with the share of each', () => {
    expect(ratingDistributionRows([2, 1, 0, 0, 1])).toEqual([
      { stars: 5, count: 2, share: 50 },
      { stars: 4, count: 1, share: 25 },
      { stars: 3, count: 0, share: 0 },
      { stars: 2, count: 0, share: 0 },
      { stars: 1, count: 1, share: 25 },
    ])
    expect(ratingDistributionRows([0, 0, 0, 0, 0])[0]?.share).toBe(0)
  })
})

describe('lockedByModeration', () => {
  const reviewed: Parameters<typeof lockedByModeration>[0] = {
    state: 'REVIEWED',
    canEdit: false,
    editableUntil: '2026-12-19T03:00:00.000Z',
    moderationStatus: 'APPROVED',
  }
  const now = new Date('2026-12-15T12:00:00.000Z')

  it('flags a review the server locked before the deadline', () => {
    expect(lockedByModeration(reviewed, now)).toBe(true)
    expect(lockedByModeration({ ...reviewed, canEdit: true }, now)).toBe(false)
    expect(lockedByModeration({ ...reviewed, moderationStatus: 'PENDING' }, now)).toBe(false)
    expect(lockedByModeration(reviewed, new Date('2026-12-20T12:00:00.000Z'))).toBe(false)
  })
})
