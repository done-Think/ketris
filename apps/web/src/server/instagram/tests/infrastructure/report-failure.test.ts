import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportInstagramFailure } from '../../http/report-failure'
import { InstagramError } from '../../domain/errors'

const mocks = vi.hoisted(() => ({ report: vi.fn() }))
vi.mock('@server/shared/observability/sentry-failure-reporter', () => ({
  failureReporter: { report: mocks.report },
}))

afterEach(() => vi.restoreAllMocks())

describe('Instagram failure report', () => {
  it('sends the provider details and logs only the error name and code', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new InstagramError(
      'INSTAGRAM_RECONNECT_REQUIRED',
      'token=private-token expired',
      502,
      { status: 400, code: 190 },
    )

    reportInstagramFailure('token_refresh', error)

    expect(mocks.report).toHaveBeenCalledWith({
      module: 'instagram',
      operation: 'token_refresh',
      error,
      details: { providerStatus: 400, providerCode: 190 },
    })
    expect(log).toHaveBeenCalledWith('[instagram] token_refresh failed.', {
      name: 'InstagramError',
      code: 'INSTAGRAM_RECONNECT_REQUIRED',
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain('private-token')
  })
})
