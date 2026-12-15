import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readInstagramSignedRequest, verifyInstagramSignedRequest } from '../../http/signed-request'
import { configureInstagramTestEnv } from '../fixtures/environment'
import { metaCallbackBody, metaSignedRequest } from '../fixtures/meta-signed-request'

const now = new Date('2026-12-12T12:00:00.000Z')
const nowSeconds = now.getTime() / 1000
const day = 86400

beforeEach(() => {
  configureInstagramTestEnv()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

function metaRequest(body: BodyInit, contentType: string) {
  return new Request('https://ketris.example/api/instagram/data-deletion', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  })
}

describe('Meta signed request', () => {
  it('accepts a request issued exactly 24 hours before or after the server clock', () => {
    expect(
      verifyInstagramSignedRequest(
        metaSignedRequest({ userId: '456', issuedAt: nowSeconds - day }),
      ),
    ).toBe('456')
    expect(
      verifyInstagramSignedRequest(
        metaSignedRequest({ userId: '456', issuedAt: nowSeconds + day }),
      ),
    ).toBe('456')
  })

  it('rejects a request issued more than 24 hours away from the server clock', () => {
    for (const issuedAt of [nowSeconds - day - 1, nowSeconds + day + 1])
      expect(() =>
        verifyInstagramSignedRequest(metaSignedRequest({ userId: '456', issuedAt })),
      ).toThrow(expect.objectContaining({ code: 'INSTAGRAM_INVALID_SIGNATURE', status: 401 }))
  })

  it('reads a numeric Meta user identifier as text', () => {
    expect(verifyInstagramSignedRequest(metaSignedRequest({ userId: 456 }))).toBe('456')
  })

  it('rejects a request signed with another secret, another algorithm or extra segments', () => {
    const valid = metaSignedRequest({ userId: '456' })
    for (const value of [
      metaSignedRequest({ userId: '456', secret: 'another-secret' }),
      metaSignedRequest({ userId: '456', algorithm: 'HMAC-SHA1' }),
      `${valid}.extra`,
      valid.split('.')[1],
      '',
    ])
      expect(() => verifyInstagramSignedRequest(value)).toThrow(
        expect.objectContaining({ code: 'INSTAGRAM_INVALID_SIGNATURE', status: 401 }),
      )
  })

  it('reads the signed request from a Meta form body', async () => {
    const request = metaRequest(
      metaCallbackBody(metaSignedRequest({ userId: '456' })),
      'application/x-www-form-urlencoded',
    )
    await expect(readInstagramSignedRequest(request)).resolves.toBe('456')
  })

  it('answers 400 when the body is not a form', async () => {
    await expect(
      readInstagramSignedRequest(metaRequest('{"signed_request":"x"}', 'application/json')),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_INVALID_REQUEST', status: 400 })
  })
})
