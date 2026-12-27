import { agendaEventStatusSchema } from '@server/agenda/schemas/agenda-event.schema'
import { contractStatusSchema } from '@server/contracts/schemas/contract.schema'
import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import { REVIEW_CONTENT_FLAGS } from '@shared/contracts/reviews/review-content-filter'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import {
  RECEIVED_REVIEW_FILTERS,
  RECEIVED_REVIEW_SUBJECTS,
  REVIEWER_TYPES,
  REVIEW_COMMENT_VISIBILITIES,
  REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
  REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
  REVIEW_DISPUTE_OUTCOMES,
  REVIEW_ID_PATTERN,
  REVIEW_LIST_MAX_PAGE_SIZE,
  REVIEW_LIST_PAGE_SIZE,
  REVIEW_MODERATION_ACTIONS,
  REVIEW_MODERATION_NOTE_MAX_LENGTH,
  REVIEW_MODERATION_QUEUE_STATUSES,
  REVIEW_MODERATION_REASONS,
  REVIEW_MODERATION_STATUSES,
  REVIEW_REPLY_MAX_LENGTH,
  REVIEW_REPLY_STATUSES,
  REVIEW_REPORT_REASONS,
  REVIEW_SOURCE_TYPES,
  REVIEW_SUBJECT_TYPES,
  isModerationReasonAllowed,
} from '@shared/contracts/reviews/review-moderation'

export function trimmedText(minimum: number, maximum: number) {
  return z
    .string()
    .trim()
    .refine(
      (text) => reviewCommentLength(text) >= minimum,
      validationRefinement('stringMin', { minimum }),
    )
    .refine(
      (text) => reviewCommentLength(text) <= maximum,
      validationRefinement('stringMax', { maximum }),
    )
}

export const reviewModerationSourceStatusSchema = z
  .enum([...agendaEventStatusSchema.options, ...contractStatusSchema.options])
  .openapi('ReviewModerationSourceStatus')

export const pageSchema = z.coerce.number().int().min(1).default(1)
export const pageSizeSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(REVIEW_LIST_MAX_PAGE_SIZE)
  .default(REVIEW_LIST_PAGE_SIZE)

export const reviewIdParamsSchema = z
  .object({ id: z.string().regex(REVIEW_ID_PATTERN) })
  .strict()
  .openapi('ReviewIdParams')

export const reviewModerationParamsSchema = z
  .object({ reviewId: z.string().regex(REVIEW_ID_PATTERN) })
  .strict()
  .openapi('ReviewModerationParams')

export const reviewerTypeSchema = z.enum(REVIEWER_TYPES).nullable()
export const sourceTypeSchema = z.enum(REVIEW_SOURCE_TYPES)
const subjectTypeSchema = z.enum(REVIEW_SUBJECT_TYPES)
export const reportReasonSchema = z.enum(REVIEW_REPORT_REASONS)
const moderationStatusSchema = z.enum(REVIEW_MODERATION_STATUSES)
const contentFlagSchema = z.enum(REVIEW_CONTENT_FLAGS)
const replyStatusSchema = z.enum(REVIEW_REPLY_STATUSES)

export const receivedReviewsQuerySchema = z
  .object({
    subject: z.enum(RECEIVED_REVIEW_SUBJECTS),
    filter: z.enum(RECEIVED_REVIEW_FILTERS).default('all'),
    page: pageSchema,
    pageSize: pageSizeSchema,
  })
  .strict()
  .openapi('ReceivedReviewsQuery')

export const reviewReplyRequestSchema = z
  .object({ body: trimmedText(1, REVIEW_REPLY_MAX_LENGTH) })
  .strict()
  .openapi('ReviewReplyRequest')

export const reviewDisputeRequestSchema = z
  .object({
    reason: reportReasonSchema,
    details: trimmedText(REVIEW_DISPUTE_DETAILS_MIN_LENGTH, REVIEW_DISPUTE_DETAILS_MAX_LENGTH),
  })
  .strict()
  .openapi('ReviewDisputeRequest')

export const reviewReplySchema = z
  .object({
    body: z.string(),
    moderationStatus: replyStatusSchema,
    createdAt: z.string(),
    updatedAt: z.string(),
    editableUntil: z.string(),
  })
  .openapi('ReviewReply')

export const reviewDisputeSchema = z
  .object({
    reason: reportReasonSchema,
    details: z.string(),
    createdAt: z.string(),
    decidedAt: z.string().nullable(),
    outcome: z.enum(REVIEW_DISPUTE_OUTCOMES).nullable(),
  })
  .openapi('ReviewDispute')

export const receivedReviewSchema = z
  .object({
    id: z.string(),
    subjectType: subjectTypeSchema,
    subjectName: z.string(),
    reviewerType: reviewerTypeSchema,
    sourceType: sourceTypeSchema,
    score: z.number().nullable(),
    comment: z.string().nullable(),
    commentHidden: z.boolean(),
    commentPublic: z.boolean(),
    createdAt: z.string(),
    reply: reviewReplySchema.nullable(),
    dispute: reviewDisputeSchema.nullable(),
    permissions: z.object({ reply: z.boolean(), editReply: z.boolean(), dispute: z.boolean() }),
  })
  .openapi('ReceivedReview')

export const receivedReviewsResponseSchema = z
  .object({
    items: z.array(receivedReviewSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .openapi('ReceivedReviewsPage')

export const reviewReplyResponseSchema = z
  .object({ reply: reviewReplySchema })
  .openapi('ReviewReplyResponse')

export const reviewDisputeResponseSchema = z
  .object({ dispute: reviewDisputeSchema })
  .openapi('ReviewDisputeResponse')

export const reviewModerationQueueQuerySchema = z
  .object({
    status: z.enum(REVIEW_MODERATION_QUEUE_STATUSES).default('pending'),
    page: pageSchema,
    pageSize: pageSizeSchema,
  })
  .strict()
  .openapi('ReviewModerationQueueQuery')

const moderationReasonItemSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('FILTER'), flags: z.array(contentFlagSchema) }),
  z.object({ kind: z.literal('REPLY_FILTER'), flags: z.array(contentFlagSchema) }),
  z.object({ kind: z.literal('DISPUTE'), reason: reportReasonSchema }),
  z.object({
    kind: z.literal('REPORTS'),
    count: z.number().int(),
    reasons: z.array(reportReasonSchema),
  }),
])

export const reviewModerationDecisionSchema = z
  .object({
    id: z.string(),
    moderatorName: z.string(),
    action: z.enum(REVIEW_MODERATION_ACTIONS),
    reason: z.enum(REVIEW_MODERATION_REASONS),
    note: z.string().nullable(),
    previousStatus: moderationStatusSchema,
    createdAt: z.string(),
  })
  .openapi('ReviewModerationDecision')

const moderationSubjectSchema = z
  .object({ reviewId: z.string(), subjectType: subjectTypeSchema, subjectName: z.string() })
  .openapi('ReviewModerationSubject')

const moderationReplySchema = z
  .object({
    body: z.string(),
    contentFlags: z.array(contentFlagSchema),
    moderationStatus: replyStatusSchema,
    updatedAt: z.string(),
  })
  .openapi('ReviewModerationReply')

const moderationReportGroupSchema = z
  .object({
    reason: reportReasonSchema,
    count: z.number().int(),
    details: z.array(z.string()),
  })
  .openapi('ReviewModerationReportGroup')

export const reviewModerationQueueItemSchema = z
  .object({
    reviewId: z.string(),
    tenantName: z.string(),
    subjectType: subjectTypeSchema,
    subjectName: z.string(),
    subjects: z.array(moderationSubjectSchema),
    reviewerType: reviewerTypeSchema,
    score: z.number().nullable(),
    excerpt: z.string().nullable(),
    reasons: z.array(moderationReasonItemSchema),
    since: z.string(),
    moderationStatus: moderationStatusSchema,
    lastDecision: reviewModerationDecisionSchema.nullable(),
  })
  .openapi('ReviewModerationQueueItem')

export const reviewModerationQueueResponseSchema = z
  .object({
    items: z.array(reviewModerationQueueItemSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .openapi('ReviewModerationQueuePage')

export const reviewModerationSummarySchema = z
  .object({ pending: z.number().int() })
  .openapi('ReviewModerationSummary')

export const reviewModerationDetailSchema = z
  .object({
    reviewId: z.string(),
    tenantName: z.string(),
    subjectType: subjectTypeSchema,
    subjectName: z.string(),
    authorName: z.string().nullable(),
    reviewerType: reviewerTypeSchema,
    source: z.object({
      type: sourceTypeSchema,
      occurredAt: z.string().nullable(),
      label: z.string().nullable(),
      status: reviewModerationSourceStatusSchema.nullable(),
    }),
    scores: z.array(z.object({ criterion: z.string(), score: z.number().int() })),
    score: z.number().nullable(),
    comment: z.string().nullable(),
    contentFlags: z.array(contentFlagSchema),
    commentVisibility: z.enum(REVIEW_COMMENT_VISIBILITIES),
    moderationStatus: moderationStatusSchema,
    createdAt: z.string(),
    updatedAt: z.string(),
    reply: moderationReplySchema.nullable(),
    dispute: reviewDisputeSchema.nullable(),
    reports: z.array(moderationReportGroupSchema),
    pendingReports: z.number().int(),
    decisions: z.array(reviewModerationDecisionSchema),
    allowedActions: z.array(z.enum(REVIEW_MODERATION_ACTIONS)),
    group: z.array(
      moderationSubjectSchema
        .extend({
          moderationStatus: moderationStatusSchema,
          reply: moderationReplySchema.nullable(),
          dispute: reviewDisputeSchema.nullable(),
          reports: z.array(moderationReportGroupSchema),
          pendingReports: z.number().int(),
          decisions: z.array(reviewModerationDecisionSchema),
          allowedActions: z.array(z.enum(REVIEW_MODERATION_ACTIONS)),
        })
        .openapi('ReviewModerationGroupMember'),
    ),
  })
  .openapi('ReviewModerationDetail')

export const reviewModerationDecisionRequestSchema = z
  .object({
    action: z.enum(REVIEW_MODERATION_ACTIONS),
    reason: z.enum(REVIEW_MODERATION_REASONS),
    note: trimmedText(0, REVIEW_MODERATION_NOTE_MAX_LENGTH).nullable().optional(),
  })
  .strict()
  .refine(({ action, reason }) => isModerationReasonAllowed(action, reason), {
    path: ['reason'],
    ...validationRefinement('reviewModerationReasonMismatch'),
  })
  .openapi('ReviewModerationDecisionRequest')

export const reviewModerationDecisionResponseSchema = z
  .object({ decision: reviewModerationDecisionSchema, moderationStatus: moderationStatusSchema })
  .openapi('ReviewModerationDecisionResult')
