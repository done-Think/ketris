import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { DELETE, GET } from '../../connection/route'
import { instagramRequest, setupInstagramApi } from '../fixtures/instagram-api'

const api = setupInstagramApi()

function connectionOf(token?: string) {
  return GET(instagramRequest('/connection', token))
}

beforeEach(() => configureInstagramTestEnv())
afterEach(() => vi.unstubAllEnvs())

describe('/api/instagram/connection', () => {
  it('answers 401 without a valid access token', async () => {
    expect((await connectionOf()).status).toBe(401)
    expect((await connectionOf('not-a-token')).status).toBe(401)
    expect((await DELETE(instagramRequest('/connection'))).status).toBe(401)
  })

  it('answers 403 to a profile without Instagram access', async () => {
    const { renter } = api.fixture
    expect((await connectionOf(renter.token)).status).toBe(403)
    expect((await DELETE(instagramRequest('/connection', renter.token))).status).toBe(403)
  })

  it('shows each user only their own connection, never one from a colleague or another tenant', async () => {
    const { owner, colleague, outsider } = api.fixture
    const accountId = await api.connect(owner.user, 'owner-account')

    const own = await connectionOf(owner.token)
    expect(own.status).toBe(200)
    expect(own.headers.get('cache-control')).toBe('no-store')
    expect(await own.json()).toMatchObject({
      configured: true,
      connected: true,
      accountId,
      username: 'owner-account',
      expired: false,
    })
    for (const other of [colleague, outsider])
      expect(await (await connectionOf(other.token)).json()).toMatchObject({
        configured: true,
        connected: false,
      })
  })

  it('disconnects only the account of the caller', async () => {
    const { agent, colleague } = api.fixture
    await api.connect(agent.user, 'agent-account')
    await api.connect(colleague.user, 'colleague-account')

    const response = await DELETE(instagramRequest('/connection', agent.token))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ connected: false })
    expect(await api.repository.connection(agent.user.tenantId, agent.user.id)).toBeNull()
    expect(
      await api.repository.connection(colleague.user.tenantId, colleague.user.id),
    ).toMatchObject({ username: 'colleague-account' })
  })

  it('reports the integration as not configured while it is disabled', async () => {
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')
    const response = await connectionOf(api.fixture.owner.token)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ configured: false, connected: false })
  })
})
