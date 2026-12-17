import '@server/openapi/zod-extend'
import { z } from 'zod'

import { lateFeeRateSchema, monthlyInterestRateSchema } from '../public/late-fee-rate-schemas'

export const updateLateFeeSettingsRequestSchema = z
  .object({ lateFeeRate: lateFeeRateSchema, monthlyInterestRate: monthlyInterestRateSchema })
  .strict()
  .openapi('UpdateLateFeeSettingsRequest')

export const lateFeeSettingsResponseSchema = z
  .object({
    lateFeeRate: z.number(),
    monthlyInterestRate: z.number(),
    updatedAt: z.string().nullable().openapi({
      description: 'Nulo enquanto a conta não definiu o padrão; os valores então são 0.',
    }),
  })
  .openapi('LateFeeSettings')
