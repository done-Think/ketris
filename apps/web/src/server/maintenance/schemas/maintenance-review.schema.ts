import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import { MAINTENANCE_REVIEW_CRITERIA } from '@shared/contracts/reviews/review-criteria'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'

import { maintenanceProviderRatingSchema } from './maintenance-provider.schema'

export const reviewCriterionSchema = z.enum(MAINTENANCE_REVIEW_CRITERIA).openapi('ReviewCriterion')

const reviewScoreSchema = z
  .object({
    criterion: reviewCriterionSchema,
    score: z.number().int().min(REVIEW_SCORE_MIN).max(REVIEW_SCORE_MAX),
  })
  .strict()
  .openapi('ReviewScore')

export const maintenanceTicketReviewRequestSchema = z
  .object({
    scores: z.array(reviewScoreSchema).min(1).max(MAINTENANCE_REVIEW_CRITERIA.length),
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
  .openapi('MaintenanceTicketReviewRequest')

export const maintenanceTicketReviewSchema = z
  .object({
    id: z.string(),
    subject: z.object({ type: z.literal('MAINTENANCE_PROVIDER'), id: z.string() }),
    source: z.object({ type: z.literal('MAINTENANCE_TICKET'), id: z.string() }),
    status: z.enum(['PUBLISHED', 'HIDDEN']),
    score: z.number().nullable(),
    scores: z.array(reviewScoreSchema),
    comment: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    editableUntil: z.string(),
  })
  .openapi('MaintenanceTicketReview')

export const maintenanceTicketReviewResponseSchema = z
  .object({ review: maintenanceTicketReviewSchema })
  .openapi('MaintenanceTicketReviewResponse')

export const maintenanceTicketReviewStatusSchema = z
  .object({
    criteria: z.array(reviewCriterionSchema),
    reviewableUntil: z.string().nullable(),
    canReview: z.boolean(),
    review: maintenanceTicketReviewSchema.nullable(),
  })
  .openapi('MaintenanceTicketReviewStatus')

export const maintenanceProviderReviewsResponseSchema = z
  .object({
    rating: maintenanceProviderRatingSchema,
    criteria: z.array(
      z.object({
        criterion: reviewCriterionSchema,
        average: z.number().nullable(),
        count: z.number().int(),
      }),
    ),
    comments: z.array(
      z.object({
        id: z.string(),
        comment: z.string(),
        authorRole: z.enum(['OWNER', 'RENTER']),
        score: z.number().nullable(),
        createdAt: z.string(),
      }),
    ),
  })
  .openapi('MaintenanceProviderReviewsResponse')
