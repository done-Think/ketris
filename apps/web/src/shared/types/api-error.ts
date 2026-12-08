import type { z } from 'zod'

import type { apiErrorCodes } from '@shared/config/api-error-codes'
import type { apiErrorBodySchema } from '@shared/schemas/api-error-body-schema'

export type ApiErrorCode = (typeof apiErrorCodes)[number]

export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>['error']
