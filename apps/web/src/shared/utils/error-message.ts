import type { ApiErrorCode } from '@shared/types/api-error'

import { apiErrorCodeOf, describeApiError, readApiErrorBody } from './api-error'

export function getApiErrorCode(error: unknown): ApiErrorCode | undefined {
  return apiErrorCodeOf(readApiErrorBody(error))
}

/**
 * Module-specific messages win. Rate-limit failures (429 and the 503 of the rate limiter) and the
 * expired trial then use the message the server already localized for the request locale, instead
 * of a generic fallback.
 */
export function extractErrorMessage(
  error: unknown,
  fallback: string,
  messagesByCode: Partial<Record<ApiErrorCode, string>> = {},
): string {
  const code = getApiErrorCode(error)
  if (code && messagesByCode[code]) return messagesByCode[code]

  const described = describeApiError(error)
  const isRateLimit =
    described.kind === 'rateLimited' || described.kind === 'temporarilyUnavailable'

  const usesServerMessage = isRateLimit || code === 'TRIAL_EXPIRED'

  return (usesServerMessage && described.serverMessage) || fallback
}
