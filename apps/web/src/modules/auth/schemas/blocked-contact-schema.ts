import { z } from 'zod'

import type { SchemaMessageTranslator } from '@shared/types'

import type { BlockedContactSchemaMessageKey } from '../types/blocked-account'

export const BLOCKED_CONTACT_SUBJECT_MAX = 120
export const BLOCKED_CONTACT_MESSAGE_MAX = 2000

export function createBlockedContactSchema(
  t: SchemaMessageTranslator<BlockedContactSchemaMessageKey>,
) {
  return z.object({
    subject: z
      .string()
      .trim()
      .min(1, t('required'))
      .max(BLOCKED_CONTACT_SUBJECT_MAX, t('subjectTooLong')),
    message: z
      .string()
      .trim()
      .min(1, t('required'))
      .max(BLOCKED_CONTACT_MESSAGE_MAX, t('messageTooLong')),
  })
}
