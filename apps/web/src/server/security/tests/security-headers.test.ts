import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, globalSecurityHeaders } from '@server/security/security-headers.mjs'

describe('security headers', () => {
  it('enforces frame protection independently of the report-only policy', () => {
    const headers = Object.fromEntries(
      globalSecurityHeaders({ NODE_ENV: 'production' }).map(({ key, value }) => [key, value]),
    )
    expect(headers['Content-Security-Policy']).toBe("frame-ancestors 'none'")
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['Permissions-Policy']).toContain('camera=()')
    expect(headers['Strict-Transport-Security']).toBe('max-age=31536000')
    expect(headers['Content-Security-Policy-Report-Only']).toContain(
      'report-uri /api/security/csp-report',
    )
  })

  it('does not enable HSTS during local development', () => {
    expect(
      globalSecurityHeaders({ NODE_ENV: 'development' }).some(
        (header) => header.key === 'Strict-Transport-Security',
      ),
    ).toBe(false)
  })

  it('allows nonced scripts and Emotion styles without allowing arbitrary inline scripts', () => {
    const policy = contentSecurityPolicy('trusted-nonce', { NODE_ENV: 'production' })
    expect(policy).toContain("script-src 'self' 'nonce-trusted-nonce'")
    expect(policy).toContain("style-src 'self' 'nonce-trusted-nonce'")
    expect(policy).toContain("style-src-attr 'unsafe-inline'")
    expect(policy).not.toContain("'unsafe-eval'")
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(policy).toContain("worker-src 'self' blob:")
  })

  it('allows the configured Sentry, API and map origins without including DSN keys or paths', () => {
    const policy = contentSecurityPolicy('nonce', {
      NODE_ENV: 'production',
      NEXT_PUBLIC_SENTRY_DSN: 'https://public-key@o123.ingest.sentry.io/123',
      NEXT_PUBLIC_API_URL: 'https://api.example.test/api',
      NEXT_PUBLIC_MAP_STYLE_URL: 'https://maps.example.test/style.json',
      CSP_CONNECT_ORIGINS: 'https://tiles.example.test',
    })
    expect(policy).toContain('https://o123.ingest.sentry.io')
    expect(policy).toContain('https://api.example.test')
    expect(policy).toContain('https://maps.example.test')
    expect(policy).toContain('https://tiles.example.test')
    expect(policy).not.toContain('public-key')
    expect(policy).not.toContain('/style.json')
  })

  it('restricts eval and websocket exceptions to development', () => {
    const policy = contentSecurityPolicy('nonce', { NODE_ENV: 'development' })
    expect(policy).toContain("'unsafe-eval'")
    expect(policy).toContain('ws: wss:')
  })

  it('keeps relative API and map URLs on the same origin', () => {
    expect(
      contentSecurityPolicy('nonce', {
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: '/bff',
        NEXT_PUBLIC_MAP_STYLE_URL: '/maps/style.json',
      }),
    ).toContain("connect-src 'self'")
  })

  it('rejects policy injection through configuration or nonce values', () => {
    expect(() => contentSecurityPolicy("bad'; script-src *")).toThrow()
    expect(() =>
      contentSecurityPolicy('nonce', {
        NODE_ENV: 'production',
        CSP_CONNECT_ORIGINS: 'https://safe.test; script-src *',
      }),
    ).toThrow()
  })
})
