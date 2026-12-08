import { describe, expect, it } from 'vitest'
import {
  isSensitiveTelemetryKey,
  scrubSensitiveTelemetry,
  withSensitiveDataScrubbing,
} from '@shared/lib/telemetry/sensitive-data-scrubber'

describe('sensitive data scrubber', () => {
  it.each(['password', 'newPassword', 'senha', 'accessToken', 'API_KEY', 'cpf', 'userEmail'])(
    'treats %s as sensitive',
    (key) => expect(isSensitiveTelemetryKey(key)).toBe(true),
  )

  it.each(['id', 'status', 'contractId', 'message', 'tenantId'])('keeps %s', (key) =>
    expect(isSensitiveTelemetryKey(key)).toBe(false),
  )

  it('redacts nested values, arrays and strings without mutating the input', () => {
    const input = { a: [{ password: 'x', ok: 1 }], note: 'cpf 123.456.789-09 / Bearer tok.en' }
    const output = scrubSensitiveTelemetry(input)
    expect(output).toEqual({
      a: [{ password: '[Filtered]', ok: 1 }],
      note: 'cpf [Filtered] / Bearer [Filtered]',
    })
    expect(input.a[0].password).toBe('x')
  })

  it('survives circular references', () => {
    const input: Record<string, unknown> = { name: 'x' }
    input.self = input
    expect(() => scrubSensitiveTelemetry(input)).not.toThrow()
  })

  it('keeps null results from the wrapped filters', () => {
    const wrapped = withSensitiveDataScrubbing({
      beforeSend: (): object | null => null,
      beforeSendTransaction: (event: object) => event,
      beforeBreadcrumb: (event: object) => event,
      beforeSendLog: (event: object) => event,
      beforeSendSpan: (span) => span,
    })
    expect(wrapped.beforeSend({})).toBeNull()
    expect(wrapped.beforeSendTransaction({ token: 't' })).toEqual({ token: '[Filtered]' })
  })
})
