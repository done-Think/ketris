// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { isLocalDashboardPreview } from '../local-dashboard-preview'

describe('isLocalDashboardPreview', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each(['localhost', 'localhost:3000', 'localhost:3002'])(
    'opens the preview in development on %s',
    (host) => {
      vi.stubEnv('NODE_ENV', 'development')
      expect(isLocalDashboardPreview(host)).toBe(true)
    },
  )

  it.each([
    null,
    '',
    '127.0.0.1:3000',
    'localhost.example.com',
    'app.ketris.com.br',
    'localhost:abc',
  ])('keeps the login for the host %j even in development', (host) => {
    vi.stubEnv('NODE_ENV', 'development')
    expect(isLocalDashboardPreview(host)).toBe(false)
  })

  it.each(['production', 'test'])('never opens the preview when running in %s', (env) => {
    vi.stubEnv('NODE_ENV', env)
    expect(isLocalDashboardPreview('localhost:3000')).toBe(false)
  })
})
