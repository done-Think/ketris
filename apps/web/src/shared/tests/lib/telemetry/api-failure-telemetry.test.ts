import * as Sentry from '@sentry/nextjs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { reportApiFailure } from '@shared/lib/telemetry/api-failure-telemetry'
import { startSentry } from '@shared/lib/telemetry/browser-sentry'

const scope = vi.hoisted(() => ({
  processors: [] as Array<(event: Record<string, unknown>) => Record<string, unknown>>,
  fingerprint: undefined as string[] | undefined,
  addEventProcessor(processor: (event: Record<string, unknown>) => Record<string, unknown>) {
    this.processors.push(processor)
  },
  setFingerprint(fingerprint: string[]) {
    this.fingerprint = fingerprint
  },
}))
vi.mock('@sentry/nextjs', () => ({
  withScope: vi.fn((callback: (current: unknown) => void) => callback(scope)),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
}))

const sentEvent = {
  event_id: 'event-1',
  release: 'ketris@abc',
  environment: 'staging',
  sdk: { name: 'sentry.javascript.nextjs' },
  request: { url: 'https://app/api/contracts/contract-123?cpf=12345678900' },
  user: { email: 'ana@ketris.dev' },
  breadcrumbs: [{ message: 'GET /api/contracts/contract-123' }],
  extra: { body: '{"cpf":"12345678900"}' },
  exception: { values: [{ type: 'TypeError', value: 'x is undefined' }] },
}

function processed() {
  return scope.processors.reduce((event, processor) => processor(event), {
    ...sentEvent,
  } as Record<string, unknown>)
}

beforeAll(() => startSentry(() => undefined))

describe('reportApiFailure', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    scope.processors.length = 0
    scope.fingerprint = undefined
  })

  it('groups server errors per module, source, status and code', () => {
    reportApiFailure(
      {
        isAxiosError: true,
        response: { status: 502, data: { error: { code: 'UPSTREAM' } } },
      },
      { source: 'query', module: 'contracts' },
    )

    expect(Sentry.captureMessage).toHaveBeenCalledWith('api.request_failed', 'error')
    expect(scope.fingerprint).toEqual([
      'api.request_failed',
      'contracts',
      'query',
      '502',
      'UPSTREAM',
    ])
  })

  it('tags a non-axios server error with its own HTTP status', () => {
    reportApiFailure(Object.assign(new Error('Face Check request failed'), { status: 500 }), {
      source: 'query',
      module: 'face_check',
    })

    expect(scope.fingerprint).toEqual(['api.request_failed', 'face_check', 'query', '500', 'Error'])
  })

  it('keeps release and environment but strips request, user, breadcrumbs and extras', () => {
    reportApiFailure(
      { isAxiosError: true, response: { status: 500, data: {} } },
      {
        source: 'mutation',
        module: 'financial',
      },
    )

    const event = processed()
    expect(event).toMatchObject({ release: 'ketris@abc', environment: 'staging' })
    expect(event).not.toHaveProperty('request')
    expect(event).not.toHaveProperty('user')
    expect(event).not.toHaveProperty('breadcrumbs')
    expect(event).not.toHaveProperty('extra')
    expect(event.tags).toEqual({
      source: 'mutation',
      module: 'financial',
      status: '500',
      code: 'NO_CODE',
    })
  })

  it('reports a bug in a query function as an exception, so the stack trace is kept', () => {
    const bug = new TypeError('x is undefined')

    reportApiFailure(bug, { source: 'query', module: 'agenda' })

    expect(Sentry.captureException).toHaveBeenCalledWith(bug)
    expect(scope.fingerprint).toEqual([
      'api.request_failed',
      'agenda',
      'query',
      'none',
      'TypeError',
    ])
    expect(processed()).toHaveProperty('exception')
  })
})
