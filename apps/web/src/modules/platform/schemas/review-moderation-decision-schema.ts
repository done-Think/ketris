import { z } from 'zod'

import {
  REVIEW_MODERATION_NOTE_MAX_LENGTH,
  REVIEW_MODERATION_REASONS,
  isModerationReasonAllowed,
} from '@shared/contracts/reviews/review-moderation'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import type { SchemaMessageTranslator } from '@shared/types'

import type { ReviewModerationChoice } from '../types/review-moderation'

export function buildReviewModerationDecisionSchema(
  t: SchemaMessageTranslator<
    'actionRequired' | 'reasonRequired' | 'reasonMismatch' | 'noteTooLong'
  >,
  choices: readonly ReviewModerationChoice[],
) {
  return z
    .object({
      choice: z.string().nullable(),
      reason: z.enum(REVIEW_MODERATION_REASONS).nullable(),
      note: z
        .string()
        .refine(
          (note) => reviewCommentLength(note) <= REVIEW_MODERATION_NOTE_MAX_LENGTH,
          t('noteTooLong'),
        ),
    })
    .transform(({ choice, reason, note }, context) => {
      const chosen = choices.find((item) => item.key === choice)
      if (!chosen) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['choice'],
          message: t('actionRequired'),
        })
        return z.NEVER
      }
      if (!reason) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reason'],
          message: t('reasonRequired'),
        })
        return z.NEVER
      }
      if (!isModerationReasonAllowed(chosen.action, reason)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reason'],
          message: t('reasonMismatch'),
        })
        return z.NEVER
      }

      return {
        reviewId: chosen.reviewId,
        payload: { action: chosen.action, reason, note: note.trim() || null },
      }
    })
}
