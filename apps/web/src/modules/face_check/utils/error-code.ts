import type { TranslationKey } from '@/i18n/types/messages.types'

import { ApiError } from '../services/api-error'

const messageCodes = [
  'STORAGE_UNAVAILABLE',
  'SESSION_NOT_FOUND',
  'SESSION_EXPIRED',
  'SESSION_NOT_IN_REVIEW',
  'INVALID_CAPTURE_STATE',
  'NO_ATTEMPTS_LEFT',
  'UNKNOWN',
  'VALIDATION_ERROR',
  'NETWORK_ERROR',
  'IMAGE_REQUIRED',
  'EVIDENCE_NOT_REVEALED',
  'EVIDENCE_NOT_FOUND',
  'PHOTO_REJECTED',
  'ANALYSIS_UNAVAILABLE',
  'ANALYSIS_TIMEOUT',
  'ANALYSIS_FAILED',
  'ANALYSIS_INVALID_RESPONSE',
  'LIVENESS_FAILED',
  'SESSION_NOT_REJECTED',
  'VERIFICATION_INCOMPLETE',
  'PERSISTENCE_BUSY',
  'AGENCY_NAME_MISSING',
  'INVITEE_NOT_ELIGIBLE',
  'CONSENT_TERMS_OUTDATED',
  'DOCUMENT_TYPE_NOT_ACCEPTED',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
] as const satisfies readonly TranslationKey<'face_check.common.errors'>[]

const captureIssues = [
  'unreadable',
  'lowResolution',
  'documentFaceNotFound',
  'looksLikeSelfie',
  'selfieFaceNotFound',
  'multipleFaces',
  'faceTooSmall',
  'tooDark',
  'tooBright',
  'blurry',
  'duplicatePhoto',
  'looksLikeDocument',
  'documentTextNotFound',
  'documentShapeNotFound',
  'spoofSuspected',
  'livenessFaceNotFound',
  'livenessDifferentPerson',
  'livenessNotTurned',
  'livenessExpired',
  'livenessIncomplete',
  'livenessNotCloser',
  'livenessSpoofSuspected',
  'livenessOutOfOrder',
] as const satisfies readonly TranslationKey<'face_check.capture.live.issues'>[]

export function extractErrorCode(error: unknown) {
  const code = error instanceof ApiError ? error.code : 'UNKNOWN'
  return messageCodes.find((messageCode) => messageCode === code)
}

export function extractCaptureIssue(error: ApiError) {
  return captureIssues.find((issue) => issue === error.reason)
}
