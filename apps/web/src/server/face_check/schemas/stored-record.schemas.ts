import { z } from 'zod'

import type { VerificationSettings } from '../types/session.types'
import type { SessionRecord } from '../types/verification.types'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export const sessionRecordSchema = z.custom<SessionRecord>(
  (value) => isObject(value) && isObject(value.session) && isObject(value.capture),
)

export const encryptedPhotoSchema = z.object({ contentType: z.string(), bytes: z.string() })

export const verificationSettingsSchema = z.object({
  agencyName: z.string(),
  faceMatchThreshold: z.number(),
  maxAttempts: z.number(),
  allowGalleryUpload: z.boolean(),
}) satisfies z.ZodType<VerificationSettings>
