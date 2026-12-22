import { z } from 'zod'

export const blockedContactTokenClaimsSchema = z.object({
  purpose: z.literal('blocked-contact'),
  sub: z.string().min(1),
  exp: z.number().int().positive(),
})
