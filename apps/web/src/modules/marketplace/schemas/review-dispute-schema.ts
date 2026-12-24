import { z } from 'zod'

import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import {
  REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
  REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
  REVIEW_REPORT_REASONS,
} from '@shared/contracts/reviews/review-moderation'
import type { SchemaMessageTranslator } from '@shared/types'

export function buildReviewDisputeSchema(
  t: SchemaMessageTranslator<'reasonRequired' | 'detailsTooShort' | 'detailsTooLong'>,
) {
  return z.object({
    reason: z
      .enum(REVIEW_REPORT_REASONS, { errorMap: () => ({ message: t('reasonRequired') }) })
      .nullable()
      .transform((value, context) => {
        if (value !== null) return value
        context.addIssue({ code: z.ZodIssueCode.custom, message: t('reasonRequired') })
        return z.NEVER
      }),
    details: z
      .string()
      .refine(
        (details) => reviewCommentLength(details) >= REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
        t('detailsTooShort'),
      )
      .refine(
        (details) => reviewCommentLength(details) <= REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
        t('detailsTooLong'),
      )
      .transform((details) => details.trim()),
  })
}
