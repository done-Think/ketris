import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/instagram/oauth/callback/route'
import { InstagramError } from '../../domain/errors'
import { actor } from '../fixtures/instagram'
import { configureInstagramTestEnv } from '../fixtures/environment'

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  verify: vi.fn(),
  finish: vi.fn(),
  report: vi.fn(),
}))
vi.mock('next-auth', () => ({ getServerSession: mocks.session }))
vi.mock('@server/auth/session/auth-options', () => ({ authOptions: {} }))
vi.mock('@server/auth/container', () => ({
  authContainer: { tokenService: { verify: mocks.verify } },
}))
vi.mock('@server/instagram/container', () => ({
  instagramContainer: { connect: { finish: mocks.finish } },
}))
vi.mock('@server/instagram/http/report-failure', () => ({ reportInstagramFailure: mocks.report }))

function callback(locale?: string) {
  return new NextRequest(
    'https://ketris.example/api/instagram/oauth/callback?code=oauth-code&state=oauth-state',
    { headers: locale ? { cookie: `NEXT_LOCALE=${locale}` } : {} },
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  configureInstagramTestEnv()
  mocks.session.mockResolvedValue({
    user: { id: actor.id },
    tenantId: actor.tenantId,
    accessToken: 'session-access-token',
    scope: 'tenant',
  })
  mocks.verify.mockResolvedValue({ sub: actor.id, tenantId: actor.tenantId, role: actor.role })
  mocks.finish.mockResolvedValue(undefined)
})
afterEach(() => vi.unstubAllEnvs())

describe('Instagram OAuth callback', () => {
  it('redirects to the profile in the locale of the visitor', async () => {
    const response = await GET(callback('en-US'))
    expect(response.headers.get('location')).toBe(
      'https://ketris.example/en/dashboard/profile?instagram=connected',
    )
    expect(mocks.report).not.toHaveBeenCalled()
  })

  it('falls back to the default locale without a locale cookie', async () => {
    const response = await GET(callback())
    expect(response.headers.get('location')).toBe(
      'https://ketris.example/pt/dashboard/profile?instagram=connected',
    )
  })

  it.each([
    new InstagramError('INSTAGRAM_OAUTH_CANCELLED'),
    new InstagramError('INSTAGRAM_OAUTH_INVALID'),
    new InstagramError('INSTAGRAM_CONNECTION_CONFLICT', undefined, 409),
  ])('does not report an expected connection outcome: $code', async (error) => {
    mocks.finish.mockRejectedValue(error)
    const response = await GET(callback('es-ES'))
    expect(response.headers.get('location')).toBe(
      'https://ketris.example/es/dashboard/profile?instagram=error',
    )
    expect(mocks.report).not.toHaveBeenCalled()
  })

  it.each([
    new InstagramError('INSTAGRAM_PROVIDER_UNAVAILABLE', undefined, 502),
    new Error('Database unavailable'),
  ])('reports an unexpected failure and still redirects with an error: %s', async (error) => {
    mocks.finish.mockRejectedValue(error)
    const response = await GET(callback('pt-BR'))
    expect(response.headers.get('location')).toBe(
      'https://ketris.example/pt/dashboard/profile?instagram=error',
    )
    expect(mocks.report).toHaveBeenCalledWith('oauth_callback', error)
  })

  it('answers through the route error handler when the integration is disabled', async () => {
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')
    const response = await GET(callback())
    expect(response.headers.get('location')).toBeNull()
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(mocks.finish).not.toHaveBeenCalled()
  })
})
