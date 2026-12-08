import { INTERACTION_NOTE_LIMIT } from '@shared/contracts/crm/interactions'
import { z } from 'zod'

export function createInteractionResultSchema(required: string, maximum: string) {
  return z.object({
    status: z.enum(['CONTACT_MADE', 'NO_RESPONSE', 'CANCELLED'], { required_error: required }),
    description: z.string().trim().max(INTERACTION_NOTE_LIMIT, maximum),
  })
}
