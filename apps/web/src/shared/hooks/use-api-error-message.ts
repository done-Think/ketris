'use client'

import { useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { describeApiError } from '@shared/utils/api-error'
import { getApiErrorCode } from '@shared/utils/error-message'

export type ApiErrorMessage = (
  error: unknown,
  fallback: string,
  messagesByCode?: Record<string, string>,
) => string

/**
 * Single place that turns an API failure into user-facing text. Order: module message for the
 * code, transversal message (429, 503 from the rate limiter, 401, 403, with Retry-After), fallback.
 */
export function useApiErrorMessage(): ApiErrorMessage {
  const t = useTranslations('common.apiErrors')

  return useCallback<ApiErrorMessage>(
    (error, fallback, messagesByCode = {}) => {
      const code = getApiErrorCode(error)
      if (code && messagesByCode[code]) return messagesByCode[code]

      const { kind, retryAfterSeconds: seconds } = describeApiError(error)
      switch (kind) {
        case 'rateLimited':
          return seconds ? t('rateLimited', { seconds }) : t('rateLimitedNoDelay')
        case 'temporarilyUnavailable':
          return seconds
            ? t('temporarilyUnavailable', { seconds })
            : t('temporarilyUnavailableNoDelay')
        case 'unauthorized':
          return t('unauthorized')
        case 'forbidden':
          return t('forbidden')
        default:
          return fallback
      }
    },
    [t],
  )
}
