import { z } from 'zod'

import type { SchemaMessageTranslator } from '@shared/types'

import { isDueDateInRange } from '@shared/contracts/financial/charge-due-date'

import { createChargeDateSchema } from './charge-date-schema'

export function createChargeFormSchema(
  t: SchemaMessageTranslator<
    | 'amountPositive'
    | 'amountTooHigh'
    | 'dateInvalid'
    | 'descriptionRequired'
    | 'dueDateOutOfRange'
    | 'descriptionTooLong'
  >,
  descriptionRequired = true,
  currentDueDate?: string,
) {
  const description = z.string().trim().max(500, t('descriptionTooLong'))

  return z
    .object({
      contract: z
        .object({ id: z.string().min(1) })
        .passthrough()
        .nullable(),
      description,
      amount: z.coerce
        .number()
        .positive(t('amountPositive'))
        .max(9999999999.99, t('amountTooHigh')),
      dueDate: createChargeDateSchema(t).pipe(
        z
          .string()
          .refine(
            (value) => value === currentDueDate || isDueDateInRange(value),
            t('dueDateOutOfRange'),
          ),
      ),
      direction: z.enum(['receivable', 'payable']),
      status: z.enum(['pending', 'scheduled']),
    })
    .refine((value) => !descriptionRequired || value.contract || value.description.length > 0, {
      message: t('descriptionRequired'),
      path: ['description'],
    })
}
