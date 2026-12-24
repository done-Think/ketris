import { z } from 'zod'

import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'
import type { SchemaMessageTranslator } from '@shared/types'

export function buildVisitReviewSchema(
  t: SchemaMessageTranslator<'scoreRequired' | 'commentTooLong'>,
) {
  const score = z
    .number()
    .int()
    .min(REVIEW_SCORE_MIN, t('scoreRequired'))
    .max(REVIEW_SCORE_MAX, t('scoreRequired'))
    .nullable()
    .transform((value, context) => {
      if (value !== null) return value
      context.addIssue({ code: z.ZodIssueCode.custom, message: t('scoreRequired') })
      return z.NEVER
    })

  return z.object({
    broker: score,
    agency: score,
    comment: z
      .string()
      .refine(
        (comment) => reviewCommentLength(comment.trim()) <= REVIEW_COMMENT_MAX_LENGTH,
        t('commentTooLong'),
      ),
  })
}
