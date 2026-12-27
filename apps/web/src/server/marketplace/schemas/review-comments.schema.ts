import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  PUBLIC_REVIEW_COMMENTS_PAGE_SIZE,
  PUBLIC_REVIEW_SUBJECT_TYPES,
  REVIEWER_TYPES,
  REVIEW_ID_PATTERN,
  REVIEW_LIST_MAX_PAGE_SIZE,
  REVIEW_REPORT_DETAILS_MAX_LENGTH,
  REVIEW_REPORT_REASONS,
  REVIEW_SOURCE_TYPES,
} from '@shared/contracts/reviews/review-moderation'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import { validationRefinement } from '@server/shared/http/validation-messages'

const reviewerTypeSchema = z.enum(REVIEWER_TYPES).nullable()
const sourceTypeSchema = z.enum(REVIEW_SOURCE_TYPES)
const replyAuthorSchema = z.enum(PUBLIC_REVIEW_SUBJECT_TYPES)

export const reviewReportParamsSchema = z
  .object({ id: z.string().regex(REVIEW_ID_PATTERN) })
  .strict()
  .openapi('ReviewReportParams')

export const publicReviewCommentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(REVIEW_LIST_MAX_PAGE_SIZE)
      .default(PUBLIC_REVIEW_COMMENTS_PAGE_SIZE),
  })
  .strict()
  .openapi('PublicReviewCommentsQuery')

export const reviewReportRequestSchema = z
  .object({
    reason: z.enum(REVIEW_REPORT_REASONS),
    details: z
      .string()
      .trim()
      .refine(
        (text) => reviewCommentLength(text) <= REVIEW_REPORT_DETAILS_MAX_LENGTH,
        validationRefinement('stringMax', { maximum: REVIEW_REPORT_DETAILS_MAX_LENGTH }),
      )
      .nullable()
      .optional(),
  })
  .strict()
  .openapi('ReviewReportRequest')

export const publicReviewCommentSchema = z
  .object({
    id: z.string(),
    reviewerType: reviewerTypeSchema,
    sourceType: sourceTypeSchema,
    score: z.number().nullable(),
    comment: z.string(),
    createdAt: z.string(),
    edited: z.boolean(),
    reply: z
      .object({ body: z.string(), createdAt: z.string(), author: replyAuthorSchema })
      .nullable(),
  })
  .openapi('PublicReviewComment')

export const publicReviewCommentsResponseSchema = z
  .object({
    items: z.array(publicReviewCommentSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .openapi('PublicReviewCommentsPage')
