import type { SchemaMessageTranslator } from '@shared/types'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_SCORE_MAX,
  REVIEW_SCORE_MIN,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'
import { z } from 'zod'

import type { ReviewCriterion } from '../types/maintenance-review'

export function createMaintenanceReviewSchema(
  criteria: readonly ReviewCriterion[],
  t: SchemaMessageTranslator<'scoreRequired' | 'commentTooLong'>,
) {
  const score = z
    .number({ invalid_type_error: t('scoreRequired'), required_error: t('scoreRequired') })
    .int(t('scoreRequired'))
    .min(REVIEW_SCORE_MIN, t('scoreRequired'))
    .max(REVIEW_SCORE_MAX, t('scoreRequired'))

  return z.object({
    scores: z.object(Object.fromEntries(criteria.map((criterion) => [criterion, score]))),
    comment: z
      .string()
      .refine(
        (comment) => reviewCommentLength(comment) <= REVIEW_COMMENT_MAX_LENGTH,
        t('commentTooLong'),
      ),
  })
}
