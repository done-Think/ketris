import axios from 'axios'

import { apiErrorBodySchema, apiErrorCodeSchema } from '@shared/schemas/api-error-body-schema'
import type { ApiErrorBody, ApiErrorCode } from '@shared/types/api-error'

export type ApiErrorKind =
  'rateLimited' | 'temporarilyUnavailable' | 'unauthorized' | 'forbidden' | 'unknown'

export interface ApiErrorDescription {
  kind: ApiErrorKind
  status?: number
  code?: ApiErrorCode
  /** Message localized by the server for the request locale. */
  serverMessage?: string
  retryAfterSeconds?: number
}

const RATE_LIMIT_UNAVAILABLE_CODES = new Set<ApiErrorCode>([
  'API_RATE_LIMIT_UNAVAILABLE',
  'AUTH_RATE_LIMIT_UNAVAILABLE',
])

/** Classifies an API failure so every module reacts to 429/503/401/403 the same way. */
export function describeApiError(error: unknown, now: number = Date.now()): ApiErrorDescription {
  if (!axios.isAxiosError(error) || !error.response) return { kind: 'unknown' }

  const { status, data, headers } = error.response
  const body = parseApiErrorBody(data)
  const code = apiErrorCodeOf(body)
  const serverMessage = body?.message
  const retryAfterSeconds = parseRetryAfter(readHeader(headers, 'retry-after'), now)

  return {
    kind: kindOf(status, code),
    status,
    ...(code ? { code } : {}),
    ...(serverMessage ? { serverMessage } : {}),
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  }
}

function kindOf(status: number, code: ApiErrorCode | undefined): ApiErrorKind {
  if (status === 429 || code === 'RATE_LIMIT_EXCEEDED') return 'rateLimited'
  if (status === 503 && code && RATE_LIMIT_UNAVAILABLE_CODES.has(code))
    return 'temporarilyUnavailable'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  return 'unknown'
}

function readHeader(headers: unknown, name: string): unknown {
  if (!headers || typeof headers !== 'object') return undefined
  const getter = (headers as { get?: unknown }).get
  if (typeof getter === 'function') {
    const value: unknown = getter.call(headers, name)
    if (value !== undefined && value !== null) return value
  }
  return (headers as Record<string, unknown>)[name]
}

/** A wait longer than this is shown as one hour: the value only feeds a message to the user. */
const MAX_RETRY_AFTER_SECONDS = 3600

/** Accepts delta-seconds or an HTTP date (RFC 9110 §10.2.3), capped at one hour. */
function parseRetryAfter(value: unknown, now: number): number | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined

  if (/^\d+$/.test(trimmed)) return Math.min(Number(trimmed), MAX_RETRY_AFTER_SECONDS)

  const date = Date.parse(trimmed)
  if (Number.isNaN(date)) return undefined
  const seconds = Math.ceil((date - now) / 1000)
  return seconds > 0 ? Math.min(seconds, MAX_RETRY_AFTER_SECONDS) : undefined
}

export function parseApiErrorBody(data: unknown): ApiErrorBody | undefined {
  const parsed = apiErrorBodySchema.safeParse(data)
  return parsed.success ? parsed.data.error : undefined
}

export function readApiErrorBody(error: unknown): ApiErrorBody | undefined {
  return axios.isAxiosError(error) ? parseApiErrorBody(error.response?.data) : undefined
}

export function apiErrorCodeOf(body: ApiErrorBody | undefined): ApiErrorCode | undefined {
  const parsed = apiErrorCodeSchema.safeParse(body?.code)
  return parsed.success ? parsed.data : undefined
}
