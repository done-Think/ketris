import { describe, expect, it } from 'vitest'

import {
  REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
  REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
  REVIEW_REPLY_MAX_LENGTH,
  REVIEW_REPORT_DETAILS_MAX_LENGTH,
} from '@shared/contracts/reviews/review-moderation'

import { receivedReviewsFiltersSchema } from '../../schemas/received-reviews-filters-schema'
import { buildReviewDisputeSchema } from '../../schemas/review-dispute-schema'
import { buildReviewReplySchema } from '../../schemas/review-reply-schema'
import { buildReviewReportSchema } from '../../schemas/review-report-schema'

const messages = (key: string) => key

function issues(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? [] : (result.error?.issues.map((issue) => issue.message) ?? [])
}

describe('review report schema', () => {
  const schema = buildReviewReportSchema(messages)

  it('requires a reason and sends empty details as null', () => {
    expect(issues(schema.safeParse({ reason: null, details: '' }))).toEqual(['reasonRequired'])
    expect(schema.parse({ reason: 'FAKE', details: '   ' })).toEqual({
      reason: 'FAKE',
      details: null,
    })
    expect(schema.parse({ reason: 'FAKE', details: ' Nunca foi cliente. ' })).toEqual({
      reason: 'FAKE',
      details: 'Nunca foi cliente.',
    })
  })

  it('limits the details to the size accepted by the API', () => {
    const details = 'a'.repeat(REVIEW_REPORT_DETAILS_MAX_LENGTH + 1)
    expect(issues(schema.safeParse({ reason: 'OFFENSIVE', details }))).toEqual(['detailsTooLong'])
  })
})

describe('review reply schema', () => {
  const schema = buildReviewReplySchema(messages)

  it('refuses a blank or too long reply and trims the one it sends', () => {
    expect(issues(schema.safeParse({ body: '   ' }))).toEqual(['bodyRequired'])
    expect(issues(schema.safeParse({ body: 'a'.repeat(REVIEW_REPLY_MAX_LENGTH + 1) }))).toEqual([
      'bodyTooLong',
    ])
    expect(schema.parse({ body: ' Obrigado! ' })).toEqual({ body: 'Obrigado!' })
  })
})

describe('review dispute schema', () => {
  const schema = buildReviewDisputeSchema(messages)

  it('requires a reason and an explanation inside the API limits', () => {
    expect(issues(schema.safeParse({ reason: null, details: 'a'.repeat(30) }))).toEqual([
      'reasonRequired',
    ])
    expect(
      issues(
        schema.safeParse({
          reason: 'FAKE',
          details: ` ${'a'.repeat(REVIEW_DISPUTE_DETAILS_MIN_LENGTH - 1)} `,
        }),
      ),
    ).toEqual(['detailsTooShort'])
    expect(
      issues(
        schema.safeParse({
          reason: 'FAKE',
          details: 'a'.repeat(REVIEW_DISPUTE_DETAILS_MAX_LENGTH + 1),
        }),
      ),
    ).toEqual(['detailsTooLong'])
    expect(
      schema.parse({
        reason: 'FAKE',
        details: ` ${'a'.repeat(REVIEW_DISPUTE_DETAILS_MIN_LENGTH)} `,
      }),
    ).toEqual({ reason: 'FAKE', details: 'a'.repeat(REVIEW_DISPUTE_DETAILS_MIN_LENGTH) })
  })
})

describe('limits shared with the API', () => {
  it('accepts a reply of exactly 1000 characters and refuses 1001', () => {
    const schema = buildReviewReplySchema(messages)
    expect(REVIEW_REPLY_MAX_LENGTH).toBe(1000)
    expect(schema.safeParse({ body: 'a'.repeat(1000) }).success).toBe(true)
    expect(issues(schema.safeParse({ body: 'a'.repeat(1001) }))).toEqual(['bodyTooLong'])
  })

  it('refuses a dispute explanation of 19 characters and accepts 20', () => {
    const schema = buildReviewDisputeSchema(messages)
    expect(REVIEW_DISPUTE_DETAILS_MIN_LENGTH).toBe(20)
    expect(issues(schema.safeParse({ reason: 'FAKE', details: 'a'.repeat(19) }))).toEqual([
      'detailsTooShort',
    ])
    expect(schema.safeParse({ reason: 'FAKE', details: 'a'.repeat(20) }).success).toBe(true)
  })

  it('accepts report details of exactly 500 characters and refuses 501', () => {
    const schema = buildReviewReportSchema(messages)
    expect(REVIEW_REPORT_DETAILS_MAX_LENGTH).toBe(500)
    expect(schema.safeParse({ reason: 'FAKE', details: 'a'.repeat(500) }).success).toBe(true)
    expect(issues(schema.safeParse({ reason: 'FAKE', details: 'a'.repeat(501) }))).toEqual([
      'detailsTooLong',
    ])
  })
})

describe('received reviews URL filters', () => {
  it('falls back to every review on the first page for values typed by hand', () => {
    expect(receivedReviewsFiltersSchema.parse({ filter: 'disputed', page: '3' })).toEqual({
      filter: 'disputed',
      page: 3,
    })
    expect(receivedReviewsFiltersSchema.parse({ filter: 'removed', page: '-2' })).toEqual({
      filter: 'all',
      page: 1,
    })
  })
})
