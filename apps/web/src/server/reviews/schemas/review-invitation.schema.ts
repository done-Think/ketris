import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import { REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'
import { REVIEW_MODERATION_STATUSES } from '@shared/contracts/reviews/review-moderation'

export const REVIEW_INVITATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export const reviewInvitationTokenParamsSchema = z
  .object({ token: z.string().regex(REVIEW_INVITATION_TOKEN_PATTERN) })
  .strict()
  .openapi('ReviewInvitationTokenParams')

const visitReviewScoreSchema = z
  .object({
    criterion: z.enum(REVIEW_CRITERIA),
    score: z.number().int().min(REVIEW_SCORE_MIN).max(REVIEW_SCORE_MAX),
  })
  .strict()
  .openapi('VisitReviewScore')

const visitReviewScoresSchema = z.array(visitReviewScoreSchema).min(1).max(REVIEW_CRITERIA.length)

export const invitationReviewRequestSchema = z
  .object({
    broker: visitReviewScoresSchema,
    agency: visitReviewScoresSchema,
    comment: z
      .string()
      .refine(
        (comment) => reviewCommentLength(comment) <= REVIEW_COMMENT_MAX_LENGTH,
        validationRefinement('stringMax', { maximum: REVIEW_COMMENT_MAX_LENGTH }),
      )
      .nullable()
      .optional(),
  })
  .strict()
  .openapi('InvitationReviewRequest')

const invitationPartySchema = z.object({
  name: z.string(),
  reviewScores: z.array(visitReviewScoreSchema).nullable(),
})

export const invitationReviewResponseSchema = z
  .object({
    state: z.enum(['OPEN', 'REVIEWED', 'CLOSED']),
    recipientName: z.string(),
    propertyLabel: z.string().nullable(),
    visitAt: z.string(),
    reviewableUntil: z.string(),
    editableUntil: z.string().nullable(),
    canEdit: z.boolean(),
    criteria: z.object({
      broker: z.array(z.enum(REVIEW_CRITERIA)),
      agency: z.array(z.enum(REVIEW_CRITERIA)),
    }),
    broker: invitationPartySchema,
    agency: invitationPartySchema,
    comment: z.string().nullable(),
    commentPublic: z.boolean(),
    moderationStatus: z.enum(REVIEW_MODERATION_STATUSES).nullable(),
  })
  .openapi('InvitationReview')
