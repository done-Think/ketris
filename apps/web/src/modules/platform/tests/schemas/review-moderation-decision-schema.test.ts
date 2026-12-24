import { describe, expect, it } from 'vitest'

import { REVIEW_MODERATION_NOTE_MAX_LENGTH } from '@shared/contracts/reviews/review-moderation'

import { buildReviewModerationDecisionSchema } from '../../schemas/review-moderation-decision-schema'
import { reviewModerationFiltersSchema } from '../../schemas/review-moderation-filters-schema'

const schema = buildReviewModerationDecisionSchema(
  (key) => key,
  [
    { key: 'APPROVE', reviewId: 'review-1', subject: null, action: 'APPROVE' },
    { key: 'HIDE_COMMENT', reviewId: 'review-1', subject: null, action: 'HIDE_COMMENT' },
    {
      key: 'review-2:REMOVE_REPLY',
      reviewId: 'review-2',
      subject: { reviewId: 'review-2', subjectType: 'BROKER', subjectName: 'Rafael Lima' },
      action: 'REMOVE_REPLY',
    },
  ],
)

function messages(values: unknown) {
  const result = schema.safeParse(values)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

describe('review moderation decision schema', () => {
  it('accepts only the choices the server allows for the review', () => {
    expect(messages({ choice: null, reason: null, note: '' })).toEqual(['actionRequired'])
    expect(messages({ choice: 'REMOVE', reason: 'FAKE', note: '' })).toEqual(['actionRequired'])
  })

  it('requires a reason that matches the action', () => {
    expect(messages({ choice: 'HIDE_COMMENT', reason: null, note: '' })).toEqual(['reasonRequired'])
    expect(messages({ choice: 'HIDE_COMMENT', reason: 'NO_VIOLATION', note: '' })).toEqual([
      'reasonMismatch',
    ])
    expect(messages({ choice: 'APPROVE', reason: 'OFFENSIVE', note: '' })).toEqual([
      'reasonMismatch',
    ])
  })

  it('sends the decision to the review of the chosen profile', () => {
    expect(schema.parse({ choice: 'APPROVE', reason: 'NO_VIOLATION', note: '  ' })).toEqual({
      reviewId: 'review-1',
      payload: { action: 'APPROVE', reason: 'NO_VIOLATION', note: null },
    })
    expect(
      schema.parse({ choice: 'review-2:REMOVE_REPLY', reason: 'OFFENSIVE', note: ' Xingou. ' }),
    ).toEqual({
      reviewId: 'review-2',
      payload: { action: 'REMOVE_REPLY', reason: 'OFFENSIVE', note: 'Xingou.' },
    })
  })
})

describe('internal note limit shared with the API', () => {
  it('accepts a note of exactly 500 characters and refuses 501', () => {
    expect(REVIEW_MODERATION_NOTE_MAX_LENGTH).toBe(500)
    expect(
      schema.safeParse({ choice: 'APPROVE', reason: 'NO_VIOLATION', note: 'a'.repeat(500) })
        .success,
    ).toBe(true)
    expect(messages({ choice: 'APPROVE', reason: 'NO_VIOLATION', note: 'a'.repeat(501) })).toEqual([
      'noteTooLong',
    ])
  })
})

describe('review moderation URL filters', () => {
  it('opens the pending tab on the first page for values typed by hand', () => {
    expect(reviewModerationFiltersSchema.parse({ tab: 'decided', page: '2' })).toEqual({
      tab: 'decided',
      page: 2,
    })
    expect(reviewModerationFiltersSchema.parse({ tab: 'all', page: '0' })).toEqual({
      tab: 'pending',
      page: 1,
    })
  })
})
