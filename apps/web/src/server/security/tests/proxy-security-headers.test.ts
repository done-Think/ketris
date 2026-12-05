// @vitest-environment node

import { NextRequest, NextResponse } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next-intl/middleware', () => ({
  default: () => (request: NextRequest) =>
    NextResponse.next({ request: { headers: request.headers } }),
}))
vi.mock('../postgres-rate-limit-store', () => ({ PostgresRateLimitStore: class {} }))

describe('page CSP nonces', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('replaces caller-supplied nonces and forwards the same policy to Next.js and the browser', async () => {
    const { proxy } = await import('../../../proxy')
    const response = await proxy(
      new NextRequest('http://localhost/pt/login', {
        headers: { 'x-nonce': 'untrusted', 'Content-Security-Policy': 'script-src *' },
      }),
    )
    const policy = response.headers.get('Content-Security-Policy-Report-Only')
    const nonce = response.headers.get('x-middleware-request-x-nonce')
    expect(nonce).toBeTruthy()
    expect(nonce).not.toBe('untrusted')
    expect(policy).toContain(`'nonce-${nonce}'`)
    expect(response.headers.get('x-middleware-request-content-security-policy')).toBe(policy)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('Content-Security-Policy')).toBeNull()
  })

  it('issues a distinct nonce for each response, including public handle rewrites', async () => {
    const { proxy } = await import('../../../proxy')
    const first = await proxy(new NextRequest('http://localhost/pt/login'))
    const second = await proxy(new NextRequest('http://localhost/@agency'))
    expect(first.headers.get('x-middleware-request-x-nonce')).not.toBe(
      second.headers.get('x-middleware-request-x-nonce'),
    )
  })
})
