import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { digest } from '@server/instagram/infrastructure/token-vault'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { POST } from '../../../oauth/start/route'
import { instagramRequest, setupInstagramApi } from '../../fixtures/instagram-api'

const api = setupInstagramApi()

function start(token?: string) {
  return POST(instagramRequest('/oauth/start', token, { method: 'POST' }))
}

beforeEach(() => configureInstagramTestEnv())
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/instagram/oauth/start', () => {
  it('answers 401 without a valid access token', async () => {
    expect((await start()).status).toBe(401)
    expect((await start('not-a-token')).status).toBe(401)
  })

  it('answers 403 to a profile without Instagram access and stores no state', async () => {
    const { renter } = api.fixture
    expect((await start(renter.token)).status).toBe(403)
    expect(await prisma.instagramOAuthState.count({ where: { actorId: renter.user.id } })).toBe(0)
  })

  it('stores a state bound to the caller and sets the verifier cookie only for the callback', async () => {
    const { agent } = api.fixture
    const response = await start(agent.token)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')

    const authorizationUrl = new URL((await response.json()).authorizationUrl)
    const state = authorizationUrl.searchParams.get('state')!
    const cookie = response.cookies.get('ketris-instagram-oauth')!
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/instagram/oauth/callback',
      maxAge: 600,
    })
    expect(
      await prisma.instagramOAuthState.findUnique({ where: { hash: digest(state) } }),
    ).toMatchObject({
      tenantId: agent.user.tenantId,
      actorId: agent.user.id,
      verifierHash: digest(cookie.value),
    })
  })

  it('answers 503 while the integration is not configured', async () => {
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')
    expect((await start(api.fixture.owner.token)).status).toBe(503)
  })
})
