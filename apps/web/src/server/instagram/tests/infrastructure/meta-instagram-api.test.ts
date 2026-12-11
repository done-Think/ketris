import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { instagramFailureDetails } from '../../domain/errors'
import { MetaInstagramApi } from '../../infrastructure/meta-instagram-api'
import { configureInstagramTestEnv } from '../fixtures/environment'

beforeEach(configureInstagramTestEnv)
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Official Instagram Login adapter', () => {
  it('reads an existing media permalink by its published identifier', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ id: 'media-1', permalink: 'https://www.instagram.com/p/live/' }),
        ),
    )
    await expect(
      new MetaInstagramApi().checkPublication('123', 'media-1', 'token'),
    ).resolves.toEqual({ available: true, permalink: 'https://www.instagram.com/p/live/' })
  })
  it('confirms account access before classifying missing media as unavailable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: 100, error_subcode: 33, type: 'IGApiException' } },
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(Response.json({ user_id: '123' }))
      .mockResolvedValue(
        Response.json({ error: { code: 100, type: 'IGApiException' } }, { status: 400 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      new MetaInstagramApi().checkPublication('123', 'missing', 'token'),
    ).resolves.toEqual({ available: false, permalink: null })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1][0])).toContain('/me?fields=user_id')
  })
  it('rejects missing media when the token belongs to another account', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ error: { code: 100, error_subcode: 33 } }, { status: 400 }),
        )
        .mockResolvedValueOnce(Response.json({ user_id: 'other-account' })),
    )
    await expect(
      new MetaInstagramApi().checkPublication('123', 'missing', 'token'),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_RECONNECT_REQUIRED' })
  })
  it('rejects missing media when the account access was revoked', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ error: { code: 100, error_subcode: 33 } }, { status: 400 }),
        )
        .mockResolvedValueOnce(Response.json({ error: { code: 190 } }, { status: 400 })),
    )
    await expect(
      new MetaInstagramApi().checkPublication('123', 'missing', 'token'),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_RECONNECT_REQUIRED' })
  })
  it.each([
    { code: 190 },
    { code: 10 },
    { code: 4 },
    { code: 100 },
    { code: 100, error_subcode: 33, is_transient: true },
  ])('does not classify provider or permission errors as missing media: %o', async (error) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error }, { status: 400 })))
    await expect(
      new MetaInstagramApi().checkPublication('123', 'media-1', 'token'),
    ).rejects.toThrow()
  })
  it('requests only the publishing permissions and binds the exact callback/state', () => {
    const url = new URL(new MetaInstagramApi().authorizeUrl('one-time-state'))
    expect(url.origin).toBe('https://www.instagram.com')
    expect(url.searchParams.get('scope')).toBe(
      'instagram_business_basic,instagram_business_content_publish',
    )
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://ketris.example/api/instagram/oauth/callback',
    )
    expect(url.searchParams.get('state')).toBe('one-time-state')
  })
  it('exchanges the code on the server and preserves large Instagram identifiers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          '{"access_token":"short-token","user_id":17841400008460057,"permissions":["instagram_business_basic","instagram_business_content_publish"]}',
        ),
      )
      .mockResolvedValueOnce(Response.json({ access_token: 'long-token', expires_in: 5184000 }))
      .mockResolvedValueOnce(
        Response.json({ user_id: '17841400008460057', username: 'monkeystecnologia' }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const token = await new MetaInstagramApi().exchange('authorization-code')
    expect(token.accountId).toBe('17841400008460057')
    expect(token.oauthUserId).toBe('17841400008460057')
    expect(token.accessToken).toBe('long-token')
    expect(fetchMock.mock.calls[0][1].body.get('client_secret')).toBe('test-app-secret')
    expect(fetchMock.mock.calls[2][1].headers).toEqual({ Authorization: 'Bearer long-token' })
  })
  it('rejects missing publishing permission and never stores a partial connection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json({
          access_token: 'short',
          user_id: '123',
          permissions: ['instagram_business_basic'],
        }),
      ),
    )
    await expect(new MetaInstagramApi().exchange('code')).rejects.toMatchObject({
      code: 'INSTAGRAM_PERMISSIONS_REQUIRED',
    })
  })
  it('accepts the data envelope and scope string in the current Meta documentation', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            data: [
              {
                access_token: 'short',
                user_id: '456',
                permissions: 'instagram_business_basic,instagram_business_content_publish',
              },
            ],
          }),
        )
        .mockResolvedValueOnce(Response.json({ access_token: 'long', expires_in: 5184000 }))
        .mockResolvedValueOnce(Response.json({ user_id: '123', username: 'monkeystecnologia' })),
    )
    await expect(new MetaInstagramApi().exchange('code')).resolves.toMatchObject({
      accountId: '123',
      oauthUserId: '456',
    })
  })
  it('maps provider failures without leaking tokens or provider response bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { error: { code: 190, message: 'sensitive-secret-token' } },
            { status: 400 },
          ),
        ),
    )
    await expect(
      new MetaInstagramApi().publish('123', 'sensitive-secret-token', 'container'),
    ).rejects.toMatchObject({
      code: 'INSTAGRAM_RECONNECT_REQUIRED',
      message: 'Não foi possível concluir a operação no Instagram.',
    })
  })
  it('keeps the Meta status, type, code and subcode in the domain error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json(
          {
            error: {
              type: 'OAuthException',
              code: 190,
              error_subcode: 463,
              is_transient: false,
              message: 'sensitive-secret-token',
            },
          },
          { status: 400 },
        ),
      ),
    )
    const error = await new MetaInstagramApi()
      .publish('123', 'sensitive-secret-token', 'container')
      .catch((caught: unknown) => caught)
    expect(error).toMatchObject({
      code: 'INSTAGRAM_RECONNECT_REQUIRED',
      provider: { status: 400, type: 'OAuthException', code: 190, subcode: 463, transient: false },
    })
    expect(instagramFailureDetails(error)).toEqual({
      providerStatus: 400,
      providerType: 'OAuthException',
      providerCode: 190,
      providerSubcode: 463,
      providerTransient: false,
    })
    expect(JSON.stringify(instagramFailureDetails(error))).not.toContain('sensitive')
  })
  it.each([
    { body: '<html><body>Bad Gateway</body></html>', status: 502 },
    { body: '', status: 503 },
  ])('keeps the HTTP status when an error body is not JSON: $status', async ({ body, status }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(body, { status })))
    const error = await new MetaInstagramApi()
      .publish('123', 'token', 'container')
      .catch((caught: unknown) => caught)
    expect(error).toMatchObject({ code: 'INSTAGRAM_PROVIDER_ERROR', provider: { status } })
    expect(instagramFailureDetails(error)).toEqual({ providerStatus: status })
  })
  it('classifies a successful response with an unreadable body as an invalid response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(new Response('<html>maintenance</html>', { status: 200 })),
    )
    const error = await new MetaInstagramApi()
      .publish('123', 'token', 'container')
      .catch((caught: unknown) => caught)
    expect(error).toMatchObject({ code: 'INSTAGRAM_INVALID_RESPONSE', provider: { status: 200 } })
    expect(instagramFailureDetails(error)).toEqual({ providerStatus: 200 })
  })
  it('keeps the network failure name and code without the provider message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(
        new TypeError('fetch failed', {
          cause: Object.assign(new Error('connect to graph.instagram.com'), {
            code: 'ECONNRESET',
          }),
        }),
      ),
    )
    const error = await new MetaInstagramApi()
      .publish('123', 'token', 'container')
      .catch((caught: unknown) => caught)
    expect(error).toMatchObject({
      code: 'INSTAGRAM_PROVIDER_UNAVAILABLE',
      provider: { network: 'TypeError:ECONNRESET' },
    })
    expect(instagramFailureDetails(error)).toEqual({ providerNetwork: 'TypeError:ECONNRESET' })
  })
  it('honors the account quota returned by Meta instead of hardcoding a limit', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ data: [{ quota_usage: 50, config: { quota_total: 50 } }] }),
        ),
    )
    await expect(new MetaInstagramApi().checkLimit('123', 'token')).rejects.toMatchObject({
      code: 'INSTAGRAM_PUBLISHING_LIMIT',
    })
  })
})
