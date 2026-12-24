import { describe, expect, it } from 'vitest'

import {
  REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
  REVIEW_MODERATION_NOTE_MAX_LENGTH,
  REVIEW_REPLY_MAX_LENGTH,
} from '@shared/contracts/reviews/review-moderation'

import {
  reviewDisputeRequestSchema,
  reviewModerationDecisionRequestSchema,
  reviewModerationSourceStatusSchema,
  reviewReplyRequestSchema,
} from '../../schemas/review-moderation.schema'

describe('review moderation request limits', () => {
  it('accepts a reply of exactly 1000 characters and refuses 1001', () => {
    expect(REVIEW_REPLY_MAX_LENGTH).toBe(1000)
    expect(reviewReplyRequestSchema.safeParse({ body: 'a'.repeat(1000) }).success).toBe(true)
    expect(reviewReplyRequestSchema.safeParse({ body: 'a'.repeat(1001) }).success).toBe(false)
  })

  it('counts an emoji of the reply as one character and ignores the spaces around it', () => {
    expect(reviewReplyRequestSchema.safeParse({ body: '😀'.repeat(1000) }).success).toBe(true)
    expect(reviewReplyRequestSchema.safeParse({ body: `  ${'a'.repeat(1000)}  ` }).success).toBe(
      true,
    )
    expect(reviewReplyRequestSchema.safeParse({ body: '   ' }).success).toBe(false)
  })

  it('refuses dispute details of 19 characters and accepts 20', () => {
    expect(REVIEW_DISPUTE_DETAILS_MIN_LENGTH).toBe(20)
    expect(
      reviewDisputeRequestSchema.safeParse({ reason: 'FAKE', details: 'a'.repeat(19) }).success,
    ).toBe(false)
    expect(
      reviewDisputeRequestSchema.safeParse({ reason: 'FAKE', details: 'a'.repeat(20) }).success,
    ).toBe(true)
    expect(
      reviewDisputeRequestSchema.safeParse({ reason: 'FAKE', details: ` ${'a'.repeat(19)} ` })
        .success,
    ).toBe(false)
  })

  it('accepts a moderation note of exactly 500 characters and refuses 501', () => {
    const decide = (note: string) =>
      reviewModerationDecisionRequestSchema.safeParse({
        action: 'APPROVE',
        reason: 'NO_VIOLATION',
        note,
      }).success

    expect(REVIEW_MODERATION_NOTE_MAX_LENGTH).toBe(500)
    expect(decide('a'.repeat(500))).toBe(true)
    expect(decide('a'.repeat(501))).toBe(false)
  })
})

describe('review moderation source status', () => {
  it('documents only the real visit and contract statuses', () => {
    expect(reviewModerationSourceStatusSchema.options).toEqual([
      'CONFIRMED',
      'PENDING',
      'RESCHEDULE',
      'CANCELLED',
      'COMPLETED',
      'NO_SHOW',
      'DRAFT',
      'IN_REVIEW',
      'AWAITING_SIGNATURE',
      'SIGNED',
      'ACTIVE',
      'CLOSED',
      'CANCELED',
    ])
    expect(reviewModerationSourceStatusSchema.safeParse('ARCHIVED').success).toBe(false)
  })
})
