import { describe, expect, it } from 'vitest'

import { ApiError, normalizeApiError } from '../services/api-error'
import { extractCaptureIssue, extractErrorCode } from '../utils/error-code'

describe('face_check error codes', () => {
  it('returns the code only when it has a face check message', () => {
    expect(extractErrorCode(new ApiError('SESSION_EXPIRED', 410))).toBe('SESSION_EXPIRED')
    expect(extractErrorCode(new ApiError('FORBIDDEN', 403))).toBeUndefined()
    expect(extractErrorCode(new Error('boom'))).toBe('UNKNOWN')
  })

  it('returns the capture issue only when it has a message', () => {
    expect(extractCaptureIssue(new ApiError('PHOTO_REJECTED', 422, 'blurry'))).toBe('blurry')
    expect(extractCaptureIssue(new ApiError('PHOTO_REJECTED', 422, 'unexpected'))).toBeUndefined()
  })

  it('maps an HTTP error with a code outside the catalog to UNKNOWN', () => {
    const error = normalizeApiError({
      isAxiosError: true,
      response: { status: 500, data: { error: { code: 'NOT_A_KETRIS_CODE', message: 'Oops' } } },
    })

    expect(error).toMatchObject({ code: 'UNKNOWN', status: 500, message: 'Oops' })
  })
})
