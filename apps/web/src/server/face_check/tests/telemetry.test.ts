// @vitest-environment node
import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '@server/shared/errors'
import { beforeSendFaceCheckEvent } from '@shared/lib/face-check-telemetry-privacy'

const sentry = vi.hoisted(() => ({
  processors: [] as ((event: object) => object)[],
  captured: [] as object[],
}))
vi.mock('@sentry/nextjs', () => ({
  withScope: (callback: (scope: object) => void) => {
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
import { reportFaceCheckFailure } from '../http/telemetry'
import { FaceCheckError } from '../http/errors'

beforeEach(() => {
  sentry.captured.length = 0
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
