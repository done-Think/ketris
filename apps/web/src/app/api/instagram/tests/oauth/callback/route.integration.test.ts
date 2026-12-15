import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { MetaInstagramApi } from '@server/instagram/infrastructure/meta-instagram-api'
import { digest } from '@server/instagram/infrastructure/token-vault'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { GET } from '../../../oauth/callback/route'
import { POST as start } from '../../../oauth/start/route'
import { instagramRequest, setupInstagramApi } from '../../fixtures/instagram-api'

const mocks = vi.hoisted(() => ({ session: vi.fn(), report: vi.fn() }))
vi.mock('next-auth', () => ({ getServerSession: mocks.session }))
vi.mock('@server/auth/session/auth-options', () => ({ authOptions: {} }))
vi.mock('@server/instagram/http/report-failure', () => ({ reportInstagramFailure: mocks.report }))

const api = setupInstagramApi()
type Actor = typeof api.fixture.owner

async function authorize(actor: Actor) {
  const response = await start(instagramRequest('/oauth/start', actor.token, { method: 'POST' }))
  const { authorizationUrl } = await response.json()
  return {
    state: new URL(authorizationUrl).searchParams.get('state')!,
    verifier: response.cookies.get('ketris-instagram-oauth')!.value,
  }
}

function signIn(actor: Actor, overrides: Record<string, unknown> = {}) {
  mocks.session.mockResolvedValue({
    user: { id: actor.user.id },
    tenantId: actor.user.tenantId,
    accessToken: actor.token,
    scope: 'tenant',
    ...overrides,
  })
}

function callback(params: Record<string, string>, verifier?: string) {
  return GET(
    new NextRequest(
      `https://ketris.example/api/instagram/oauth/callback?${new URLSearchParams(params)}`,
      { headers: verifier ? { cookie: `ketris-instagram-oauth=${verifier}` } : {} },
    ),
  )
}

function outcomeOf(response: Response) {
  return new URL(response.headers.get('location')!).searchParams.get('instagram')
}

function connectionOf(actor: Actor) {
  return api.repository.connection(actor.user.tenantId, actor.user.id)
}

beforeEach(() => {
  configureInstagramTestEnv()
  mocks.session.mockReset()
  mocks.report.mockReset()
  vi.spyOn(MetaInstagramApi.prototype, 'exchange').mockImplementation(async () => {
    const accountId = randomUUID()
    return {
      accountId,
      oauthUserId: accountId,
      username: 'callback-account',
      accessToken: 'meta-access-token',
      expiresIn: 60 * 86400,
    }
  })
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await prisma.instagramConnection.deleteMany({
    where: { tenantId: { in: [api.fixture.tenant.id, api.fixture.foreign.id] } },
  })
})

describe('GET /api/instagram/oauth/callback', () => {
  it('connects the account, consumes the state and clears the verifier cookie', async () => {
    const { agent } = api.fixture
    const { state, verifier } = await authorize(agent)
    signIn(agent)

    const response = await callback({ state, code: 'meta-code' }, verifier)
    expect(response.status).toBe(307)
    expect(outcomeOf(response)).toBe('connected')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
    expect(response.cookies.get('ketris-instagram-oauth')).toMatchObject({
      value: '',
      maxAge: 0,
      path: '/api/instagram/oauth/callback',
    })
    expect(MetaInstagramApi.prototype.exchange).toHaveBeenCalledWith('meta-code')
    expect(await connectionOf(agent)).toMatchObject({ username: 'callback-account' })
    expect(
      await prisma.instagramOAuthState.findUnique({ where: { hash: digest(state) } }),
    ).toBeNull()
  })

  it('rejects a state that was already used', async () => {
    const { agent } = api.fixture
    const { state, verifier } = await authorize(agent)
    signIn(agent)
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('connected')
    await api.repository.disconnect(agent.user.tenantId, agent.user.id)

    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    expect(await connectionOf(agent)).toBeNull()
  })

  it('rejects an expired state', async () => {
    const { agent } = api.fixture
    const { state, verifier } = await authorize(agent)
    await prisma.instagramOAuthState.update({
      where: { hash: digest(state) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    signIn(agent)

    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    expect(MetaInstagramApi.prototype.exchange).not.toHaveBeenCalled()
    expect(await connectionOf(agent)).toBeNull()
  })

  it('rejects a missing or different verifier cookie', async () => {
    const { agent } = api.fixture
    const { state } = await authorize(agent)
    const other = await authorize(agent)
    signIn(agent)

    expect(outcomeOf(await callback({ state, code: 'meta-code' }))).toBe('error')
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, other.verifier))).toBe('error')
    expect(MetaInstagramApi.prototype.exchange).not.toHaveBeenCalled()
    expect(await connectionOf(agent)).toBeNull()
  })

  it('rejects a state started by another user', async () => {
    const { agent, colleague } = api.fixture
    const { state, verifier } = await authorize(agent)
    signIn(colleague)

    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    expect(await connectionOf(colleague)).toBeNull()
    expect(await connectionOf(agent)).toBeNull()
  })

  it('rejects the callback without a tenant session, from the platform or when Meta reports an error', async () => {
    const { agent } = api.fixture
    const { state, verifier } = await authorize(agent)

    mocks.session.mockResolvedValue(null)
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    signIn(agent, { scope: 'platform' })
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    signIn(agent)
    expect(
      outcomeOf(await callback({ state, code: 'meta-code', error: 'access_denied' }, verifier)),
    ).toBe('error')
    expect(MetaInstagramApi.prototype.exchange).not.toHaveBeenCalled()
    expect(
      await prisma.instagramOAuthState.findUnique({ where: { hash: digest(state) } }),
    ).not.toBeNull()
  })

  it('rejects a session whose access token belongs to another user or tenant', async () => {
    const { agent, colleague, outsider } = api.fixture
    const { state, verifier } = await authorize(agent)

    signIn(agent, { accessToken: colleague.token })
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    signIn(agent, { tenantId: outsider.user.tenantId })
    expect(outcomeOf(await callback({ state, code: 'meta-code' }, verifier))).toBe('error')
    expect(MetaInstagramApi.prototype.exchange).not.toHaveBeenCalled()
    expect(await connectionOf(agent)).toBeNull()
  })

  it('rejects a profile without Instagram access', async () => {
    const { renter } = api.fixture
    signIn(renter)

    expect(outcomeOf(await callback({ state: 'any-state', code: 'meta-code' }, 'verifier'))).toBe(
      'error',
    )
    expect(MetaInstagramApi.prototype.exchange).not.toHaveBeenCalled()
  })
})
