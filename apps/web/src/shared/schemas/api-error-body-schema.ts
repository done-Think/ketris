import { z } from 'zod'

import { apiErrorCodes } from '@shared/config/api-error-codes'

export const apiErrorCodeSchema = z.enum(apiErrorCodes)

export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string().optional().catch(undefined),
    message: z.string().optional().catch(undefined),
    reason: z.string().optional().catch(undefined),
    details: z.unknown().optional(),
  }),
})
