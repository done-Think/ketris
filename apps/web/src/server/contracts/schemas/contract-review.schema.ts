import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  CONTRACT_REVIEW_MOMENTS,
  CONTRACT_REVIEW_OPTIONAL_CRITERIA,
  CONTRACT_REVIEW_REQUIRED_CRITERIA,
} from '@shared/contracts/reviews/contract-review'
import { REVIEW_MODERATION_STATUSES } from '@shared/contracts/reviews/review-moderation'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'

const contractCriteria = [
  ...CONTRACT_REVIEW_REQUIRED_CRITERIA,
  ...CONTRACT_REVIEW_OPTIONAL_CRITERIA,
] as const

const contractReviewScoreSchema = z
  .object({
    criterion: z.enum(contractCriteria),
    score: z.number().int().min(REVIEW_SCORE_MIN).max(REVIEW_SCORE_MAX),
  })
  .strict()

export const contractReviewRequestSchema = z
  .object({
    scores: z.array(contractReviewScoreSchema).min(1).max(contractCriteria.length),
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
  .openapi('ContractReviewRequest')

const reviewScoreSchema = z.object({
  criterion: z.enum(contractCriteria),
  score: z.number().int(),
})

export const contractReviewSchema = z
  .object({
    id: z.string(),
    subject: z.object({ type: z.literal('AGENCY'), id: z.string() }),
    source: z.object({ type: z.literal('CONTRACT'), id: z.string() }),
    status: z.enum(['PUBLISHED', 'HIDDEN']),
    score: z.number().nullable(),
    scores: z.array(reviewScoreSchema),
    comment: z.string().nullable(),
    commentPublic: z.boolean(),
    moderationStatus: z.enum(REVIEW_MODERATION_STATUSES),
    createdAt: z.string(),
    updatedAt: z.string(),
    editableUntil: z.string(),
    canEdit: z.boolean(),
  })
  .openapi('ContractReview')

export const contractReviewResponseSchema = z
  .object({ review: contractReviewSchema })
  .openapi('ContractReviewResponse')

const contractReviewPeriodSchema = z.object({
  key: z
    .string()
    .openapi({ description: 'S1, S2… para cada 6 meses do contrato, ou END no encerramento.' }),
  moment: z.enum(CONTRACT_REVIEW_MOMENTS),
})

export const contractReviewStatusSchema = z
  .object({
    criteria: z.array(z.enum(contractCriteria)),
    optionalCriteria: z.array(z.enum(contractCriteria)),
    reviewableUntil: z.string().nullable(),
    canReview: z.boolean(),
    period: contractReviewPeriodSchema.nullable(),
    reviewerType: z.enum(['RENTER', 'LANDLORD']).nullable(),
    review: contractReviewSchema.nullable(),
  })
  .openapi('ContractReviewStatus')

export const contractReviewPromptsResponseSchema = z
  .object({
    prompts: z.array(
      z.object({
        contractId: z.string(),
        contractCode: z.string(),
        propertyTitle: z.string(),
        agencyName: z.string(),
        period: z.string(),
        moment: z.enum(CONTRACT_REVIEW_MOMENTS),
        reviewableUntil: z.string(),
      }),
    ),
  })
  .openapi('ContractReviewPromptsResponse')
