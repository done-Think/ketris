import { z } from 'zod'

import type { SchemaMessageTranslator } from '@shared/types'

export function createWaiveLateFeesSchema(
  t: SchemaMessageTranslator<'chooseOne' | 'reasonRequired' | 'reasonTooLong'>,
) {
  return z
    .object({
      waiveLateFee: z.boolean(),
      waiveInterest: z.boolean(),
      reason: z.string().trim().min(3, t('reasonRequired')).max(500, t('reasonTooLong')),
    })
    .refine((value) => value.waiveLateFee || value.waiveInterest, {
      message: t('chooseOne'),
      path: ['waiveLateFee'],
    })
}
