import { z } from 'zod'

import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import { REVIEW_REPLY_MAX_LENGTH } from '@shared/contracts/reviews/review-moderation'
import type { SchemaMessageTranslator } from '@shared/types'

export function buildReviewReplySchema(t: SchemaMessageTranslator<'bodyRequired' | 'bodyTooLong'>) {
  return z.object({
    body: z
      .string()
      .refine((body) => reviewCommentLength(body) > 0, t('bodyRequired'))
      .refine((body) => reviewCommentLength(body) <= REVIEW_REPLY_MAX_LENGTH, t('bodyTooLong'))
      .transform((body) => body.trim()),
  })
}
