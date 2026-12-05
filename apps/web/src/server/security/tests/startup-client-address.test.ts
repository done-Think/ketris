import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@sentry/nextjs', () => ({ init: vi.fn(), captureRequestError: vi.fn() }))

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('VERCEL', '')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('server startup', () => {
  it('fails with a clear message in production without a trusted client IP source', async () => {
    vi.stubEnv('TRUSTED_CLIENT_IP_HEADER', '')
    const { register } = await import('@/instrumentation')

    await expect(register()).rejects.toThrow(/TRUSTED_CLIENT_IP_HEADER/)
  })

  it('starts in production behind a configured trusted proxy header', async () => {
    vi.stubEnv('TRUSTED_CLIENT_IP_HEADER', 'CloudFront-Viewer-Address')
    const { register } = await import('@/instrumentation')

    await expect(register()).resolves.toBeUndefined()
  })
})
