import '@server/openapi/zod-extend'
import { z } from 'zod'

export const blockedContactRequestSchema = z
  .object({
    contactToken: z.string().min(1).openapi({
      description:
        'contactToken devolvido pelo login com outcome ACCOUNT_BLOCKED (vale 15 minutos).',
    }),
    subject: z.string().trim().min(1).max(120),
    message: z.string().trim().min(1).max(2000),
  })
  .strict()
  .openapi('BlockedContactRequest')

export const blockedContactResponseSchema = z
  .object({ sent: z.literal(true) })
  .openapi('BlockedContactResponse')
