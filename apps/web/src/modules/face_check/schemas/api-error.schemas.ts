import { z } from 'zod'

export const apiErrorDetailsSchema = z.object({ reason: z.string() })
