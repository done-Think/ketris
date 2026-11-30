import axios from 'axios'

import { describeApiError } from './api-error'

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined

  const code = error.response?.data?.error?.code

  return typeof code === 'string' ? code : undefined
}

/**
 * Module-specific messages win. Rate-limit failures (429 and the 503 of the rate limiter) then use
 * the message the proxy already localized for the request locale, instead of a generic fallback.
 */
export function extractErrorMessage(
  error: unknown,
  fallback: string,
  messagesByCode: Record<string, string> = {},
): string {
  const code = getApiErrorCode(error)
  if (code && messagesByCode[code]) return messagesByCode[code]

  const described = describeApiError(error)
  const isRateLimit =
    described.kind === 'rateLimited' || described.kind === 'temporarilyUnavailable'

  return (isRateLimit && described.serverMessage) || fallback
}
