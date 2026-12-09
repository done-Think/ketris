// @vitest-environment node
import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '@server/shared/errors'
import { beforeSendFaceCheckEvent } from '@shared/lib/face-check-telemetry-privacy'

const sentry = vi.hoisted(() => ({
  processors: [] as ((event: object) => object)[],
  captured: [] as object[],
  unavailable: false,
  flush: vi.fn(),
  after: vi.fn(),
}))
vi.mock('next/server', async (actual) => ({
  ...(await actual<typeof import('next/server')>()),
  after: sentry.after,
}))
vi.mock('@sentry/nextjs', () => ({
  flush: sentry.flush,
  withScope: (callback: (scope: object) => void) => {
    if (sentry.unavailable) throw new Error('Sentry transport down')
    const processors: ((event: object) => object)[] = []
    sentry.processors = processors
    callback({
      addEventProcessor: (processor: (event: object) => object) => processors.push(processor),
    })
  },
  captureMessage: (message: string) => {
    const inherited = {
      event_id: 'a'.repeat(32),
      message,
      request: { url: 'https://app.test/face-check/capture/private-token' },
      user: { email: 'maria@example.test' },
      extra: { cpf: '12345678900' },
    }
    sentry.captured.push(
      sentry.processors.reduce<object>((event, processor) => processor(event), inherited),
    )
  },
}))

import { withFaceCheckErrors } from '../http/with-face-check-errors'
import { flushFaceCheckReports, reportFaceCheckFailure } from '../http/telemetry'
import { FaceCheckError } from '../http/errors'

beforeEach(() => {
  sentry.captured.length = 0
  sentry.unavailable = false
  vi.clearAllMocks()
})

function delivered() {
  return sentry.captured.map((event) => beforeSendFaceCheckEvent(event as never))
}

describe('face_check failure telemetry', () => {
  it('sends the operation and the domain code and nothing from the error or the request', () => {
    reportFaceCheckFailure('evidence_purge', new FaceCheckError('PHOTO_PURGE_FAILED', 503))

    expect(delivered()).toEqual([
      {
        type: undefined,
        event_id: 'a'.repeat(32),
        platform: 'javascript',
        level: 'error',
        message: 'face_check.unexpected_failure',
        fingerprint: ['face_check', 'evidence_purge', 'PHOTO_PURGE_FAILED'],
        tags: { module: 'face_check', code: 'PHOTO_PURGE_FAILED', operation: 'evidence_purge' },
      },
    ])
  })

  it('reports an error outside the domain as INTERNAL_ERROR without its message', () => {
    reportFaceCheckFailure('analysis_job', new Error('Maria da Silva 12345678900 s3://private-key'))

    const [event] = delivered()
    expect(event).toMatchObject({ tags: { code: 'INTERNAL_ERROR', operation: 'analysis_job' } })
    expect(JSON.stringify(event)).not.toMatch(/Maria|12345678900|private/)
  })

  it('reports a 5xx domain error answered by a face_check route with its code', async () => {
    const handler = withFaceCheckErrors(async () => {
      throw new FaceCheckError('STORAGE_UNAVAILABLE', 503)
    })

    const response = await handler(new Request('https://app.test/api/face_check/sessions'))

    expect(response.status).toBe(503)
    expect(delivered()).toEqual([
      expect.objectContaining({
        fingerprint: ['face_check', 'request', 'STORAGE_UNAVAILABLE'],
        tags: { module: 'face_check', code: 'STORAGE_UNAVAILABLE' },
      }),
    ])
  })

  it('keeps the route answer when the report itself fails', async () => {
    sentry.unavailable = true
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const handler = withFaceCheckErrors(async () => {
      throw new FaceCheckError('STORAGE_UNAVAILABLE', 503)
    })

    const response = await handler(new Request('https://app.test/api/face_check/sessions'))

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: { code: 'STORAGE_UNAVAILABLE' } })
    expect(() =>
      reportFaceCheckFailure('liveness_check', new FaceCheckError('ANALYSIS_UNAVAILABLE', 503)),
    ).not.toThrow()
  })

  it('sends the same failure once per minute', () => {
    vi.useFakeTimers()
    const failure = new FaceCheckError('EMAIL_DELIVERY_UNAVAILABLE', 503)

    reportFaceCheckFailure('invitation_email', failure)
    reportFaceCheckFailure('invitation_email', failure)
    expect(sentry.captured).toHaveLength(1)

    vi.advanceTimersByTime(60_000)
    reportFaceCheckFailure('invitation_email', failure)
    expect(sentry.captured).toHaveLength(2)
    vi.useRealTimers()
  })

  it('waits for the reports to be sent before the worker function ends', () => {
    flushFaceCheckReports()

    expect(sentry.flush).not.toHaveBeenCalled()
    sentry.after.mock.calls[0][0]()
    expect(sentry.flush).toHaveBeenCalledWith(2000)
  })

  it('does not report a face_check route refusal below 500', async () => {
    const handler = withFaceCheckErrors(async (): Promise<NextResponse> => {
      throw new AppError('SESSION_NOT_FOUND', { status: 404, code: 'SESSION_NOT_FOUND' })
    })

    expect((await handler(new Request('https://app.test/api/face_check/sessions'))).status).toBe(
      404,
    )
    expect(sentry.captured).toHaveLength(0)
  })
})
