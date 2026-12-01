import { describe, expect, it } from 'vitest'

import { describeApiError } from '../../utils/api-error'

function axiosError(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Record<string, unknown> {
  return { isAxiosError: true, response: { status, data: body, headers } }
}

describe('describeApiError', () => {
  it('describes a 429 with the server message and the Retry-After seconds', () => {
    const error = axiosError(
      429,
      { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Muitas requisições.' } },
      { 'retry-after': '42' },
    )

    expect(describeApiError(error)).toEqual({
      kind: 'rateLimited',
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      serverMessage: 'Muitas requisições.',
      retryAfterSeconds: 42,
    })
  })

  it.each(['API_RATE_LIMIT_UNAVAILABLE', 'AUTH_RATE_LIMIT_UNAVAILABLE'])(
    'describes the 503 %s from the rate limiter as temporarily unavailable',
    (code) => {
      const error = axiosError(
        503,
        { error: { code, message: 'Indisponível.' } },
        { 'retry-after': '60' },
      )

      expect(describeApiError(error)).toMatchObject({
        kind: 'temporarilyUnavailable',
        status: 503,
        code,
        retryAfterSeconds: 60,
      })
    },
  )

  it('caps an absurd Retry-After at one hour', () => {
    const error = axiosError(429, {}, { 'retry-after': '99999999' })

    expect(describeApiError(error).retryAfterSeconds).toBe(3600)
  })

  it('reads Retry-After given as an HTTP date', () => {
    const now = Date.parse('2026-11-30T12:00:00Z')
    const error = axiosError(429, {}, { 'retry-after': 'Mon, 30 Nov 2026 12:01:30 GMT' })

    expect(describeApiError(error, now).retryAfterSeconds).toBe(90)
  })

  it.each(['abc', '-5', '', 'Mon, 30 Nov 2026 11:00:00 GMT'])(
    'ignores the unusable Retry-After value %j',
    (value) => {
      const now = Date.parse('2026-11-30T12:00:00Z')
      const error = axiosError(429, {}, { 'retry-after': value })

      expect(describeApiError(error, now).retryAfterSeconds).toBeUndefined()
    },
  )

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'unknown'],
    [500, 'unknown'],
  ] as const)('maps the status %i to the kind %s', (status, kind) => {
    expect(describeApiError(axiosError(status, {})).kind).toBe(kind)
  })

  it('describes errors that are not from the API as unknown, without details', () => {
    expect(describeApiError(new Error('boom'))).toEqual({ kind: 'unknown' })
  })
})
