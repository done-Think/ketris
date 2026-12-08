import { describe, expect, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'

import { sessionStatusSchema } from '../schemas/api.schemas'
import {
  encryptedPhotoSchema,
  sessionRecordSchema,
  verificationSettingsSchema,
} from '../schemas/stored-record.schemas'
import type { SessionStatus } from '../types/session.types'

describe('face_check stored record schemas', () => {
  it('accepts a session record with a session and a capture object', () => {
    expect(sessionRecordSchema.safeParse({ session: { id: 's-1' }, capture: {} }).success).toBe(
      true,
    )
  })

  it.each([null, [], { session: {} }, { session: [], capture: {} }, { session: {}, capture: 1 }])(
    'refuses a session record without the session and capture objects: %o',
    (value) => {
      expect(sessionRecordSchema.safeParse(value).success).toBe(false)
    },
  )

  it('refuses photos and settings with missing or wrong fields', () => {
    expect(encryptedPhotoSchema.safeParse({ contentType: 'image/jpeg' }).success).toBe(false)
    expect(
      verificationSettingsSchema.safeParse({
        agencyName: 'Imobiliária',
        faceMatchThreshold: '0.8',
        maxAttempts: 3,
        allowGalleryUpload: false,
      }).success,
    ).toBe(false)
  })

  it('lists every session status', () => {
    expectTypeOf<z.infer<typeof sessionStatusSchema>>().toEqualTypeOf<SessionStatus>()
  })
})
