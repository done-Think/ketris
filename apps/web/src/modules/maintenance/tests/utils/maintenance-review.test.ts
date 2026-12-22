import { describe, expect, it } from 'vitest'

import { createMaintenanceReviewSchema } from '../../schemas/maintenance-review-schema'
import type { MaintenanceTicketReviewStatus } from '../../types/maintenance-review'
import {
  buildMaintenanceReviewPayload,
  isReviewEditable,
  lastDayBefore,
  maintenanceReviewCardState,
  maintenanceReviewDefaultValues,
  providerRatingTone,
  reviewDaysLeft,
} from '../../utils/maintenance-review'

const status: MaintenanceTicketReviewStatus = {
  criteria: ['SERVICE', 'RESOLUTION'],
  reviewableUntil: '2027-01-12T03:00:00.000Z',
  canReview: true,
  review: null,
}

const review = {
  id: 'review-1',
  source: { type: 'MAINTENANCE_TICKET' as const, id: 'ticket-1' },
  subject: { type: 'MAINTENANCE_PROVIDER' as const, id: 'provider-1' },
  scores: [{ criterion: 'RESOLUTION' as const, score: 2 }],
  score: 2,
  comment: null,
  status: 'PUBLISHED' as const,
  editableUntil: '2027-01-09T03:00:00.000Z',
  createdAt: '2027-01-01T15:00:00.000Z',
  updatedAt: '2027-01-01T15:00:00.000Z',
}

describe('maintenance review helpers', () => {
  it('picks the card state from the server answer', () => {
    expect(maintenanceReviewCardState(status)).toBe('open')
    expect(maintenanceReviewCardState({ ...status, canReview: false, review })).toBe('reviewed')
    expect(maintenanceReviewCardState({ ...status, canReview: false })).toBe('closed')
    expect(
      maintenanceReviewCardState({ ...status, canReview: false, reviewableUntil: null }),
    ).toBeNull()
  })

  it('shows the last day before an exclusive deadline and closes editing at the deadline', () => {
    expect(lastDayBefore('2027-01-12T03:00:00.000Z').toISOString()).toBe('2027-01-12T02:59:59.999Z')
    expect(isReviewEditable(review, new Date('2027-01-09T02:59:59.999Z'))).toBe(true)
    expect(isReviewEditable(review, new Date('2027-01-09T03:00:00.000Z'))).toBe(false)
  })

  it('starts the form from the saved review and sends only rated criteria in the asked order', () => {
    const values = maintenanceReviewDefaultValues(status.criteria, review)
    expect(values).toEqual({ scores: { SERVICE: null, RESOLUTION: 2 }, comment: '' })
    expect(maintenanceReviewDefaultValues(status.criteria, null).scores).toEqual({
      SERVICE: null,
      RESOLUTION: null,
    })
    expect(
      buildMaintenanceReviewPayload(status.criteria, {
        scores: { RESOLUTION: 2, SERVICE: 5 },
        comment: '   ',
      }),
    ).toEqual({
      scores: [
        { criterion: 'SERVICE', score: 5 },
        { criterion: 'RESOLUTION', score: 2 },
      ],
      comment: null,
    })
  })

  it('counts the days left until the last day to rate in the São Paulo calendar', () => {
    const deadline = '2027-01-12T03:00:00.000Z'
    expect(reviewDaysLeft(deadline, new Date('2027-01-05T12:00:00.000Z'))).toBe(6)
    expect(reviewDaysLeft(deadline, new Date('2027-01-11T02:59:00.000Z'))).toBe(1)
    expect(reviewDaysLeft(deadline, new Date('2027-01-11T03:00:00.000Z'))).toBe(0)
    expect(reviewDaysLeft(deadline, new Date('2027-01-12T02:59:00.000Z'))).toBe(0)
    expect(reviewDaysLeft(deadline, new Date('2027-01-20T12:00:00.000Z'))).toBe(0)
  })

  it('starts a new review with the first criterion at the star picked on the card', () => {
    expect(maintenanceReviewDefaultValues(['SERVICE', 'RESOLUTION'], null, 4)).toEqual({
      scores: { SERVICE: 4, RESOLUTION: null },
      comment: '',
    })
    expect(maintenanceReviewDefaultValues(['SERVICE', 'RESOLUTION'], null)).toEqual({
      scores: { SERVICE: null, RESOLUTION: null },
      comment: '',
    })
  })

  it('picks the provider rating tone: alert first, then rated or unrated', () => {
    const rating = { average: 4.2, reviewCount: 2, reviewedTicketCount: 1, lowRatingAlert: false }
    expect(providerRatingTone(null)).toBeNull()
    expect(providerRatingTone(rating)).toBe('rated')
    expect(providerRatingTone({ ...rating, average: null })).toBe('unrated')
    expect(providerRatingTone({ ...rating, average: 1.5, lowRatingAlert: true })).toBe('alert')
  })

  it('validates scores from 1 to 5 for every asked criterion and the comment as the server counts it', () => {
    const schema = createMaintenanceReviewSchema(status.criteria, (key) => key)
    expect(schema.safeParse({ scores: { SERVICE: 5, RESOLUTION: 1 }, comment: '' }).success).toBe(
      true,
    )
    for (const score of [null, 0, 6, 2.5]) {
      const result = schema.safeParse({ scores: { SERVICE: score, RESOLUTION: 3 }, comment: '' })
      expect(result.error?.issues[0]).toMatchObject({
        path: ['scores', 'SERVICE'],
        message: 'scoreRequired',
      })
    }
    expect(
      schema.safeParse({ scores: { SERVICE: 5, RESOLUTION: 3 }, comment: ` ${'😀'.repeat(1000)} ` })
        .success,
    ).toBe(true)
    expect(
      schema.safeParse({ scores: { SERVICE: 5, RESOLUTION: 3 }, comment: '😀'.repeat(1001) }).error
        ?.issues[0]?.message,
    ).toBe('commentTooLong')
  })
})
