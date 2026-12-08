import axios from 'axios'

import { apiErrorCodeOf, parseApiErrorBody } from '@shared/utils/api-error'

import { apiErrorDetailsSchema } from '../schemas/api-error.schemas'
import type { ApiErrorCode } from '../types/api.types'

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number
  readonly reason: string | null
  readonly details: unknown

  constructor(
    code: ApiErrorCode,
    status: number,
    reason: string | null = null,
    message?: string,
    details?: unknown,
  ) {
    super(message || code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.reason = reason
    this.details = details
  }
}

export function normalizeApiError(error: unknown, status = 0): ApiError {
  if (error instanceof ApiError) return error
  const response = axios.isAxiosError(error) ? error.response : undefined
  const body = parseApiErrorBody(response ? response.data : error)
  return new ApiError(
    apiErrorCodeOf(body) ?? (response ? 'UNKNOWN' : 'NETWORK_ERROR'),
    response?.status ?? status,
    body?.reason ?? apiErrorDetailsSchema.safeParse(body?.details).data?.reason ?? null,
    body?.message,
    body?.details,
  )
}
