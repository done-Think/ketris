import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  LATE_FEE_RATE_MAX,
  LATE_FEE_RATE_STEP,
  MONTHLY_INTEREST_RATE_MAX,
} from '@shared/contracts/financial/late-fee-rates'

export const lateFeeRateSchema = z
  .number()
  .min(0)
  .max(LATE_FEE_RATE_MAX)
  .multipleOf(LATE_FEE_RATE_STEP)
  .openapi({ description: 'Multa por atraso em percentual (2 = 2%).', example: 2 })

export const monthlyInterestRateSchema = z
  .number()
  .min(0)
  .max(MONTHLY_INTEREST_RATE_MAX)
  .multipleOf(LATE_FEE_RATE_STEP)
  .openapi({
    description: 'Juros ao mês em percentual (1 = 1%), proporcionais aos dias de atraso.',
    example: 1,
  })
