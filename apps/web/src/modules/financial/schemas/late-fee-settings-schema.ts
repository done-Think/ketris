import { z } from 'zod'

import { createRequiredRateTextSchemas } from '@shared/schemas/late-fee-rate-schema'
import type { SchemaMessageTranslator } from '@shared/types'

export function createLateFeeSettingsSchema(
  t: SchemaMessageTranslator<
    'rateRequired' | 'rateInvalid' | 'lateFeeRateTooHigh' | 'monthlyInterestRateTooHigh'
  >,
) {
  return z.object(createRequiredRateTextSchemas(t))
}
