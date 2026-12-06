import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CspViolation } from '../types/csp-report.types'

const { deferred, capture, flush, processors } = vi.hoisted(() => ({
  deferred: [] as (() => Promise<void>)[],
  capture: vi.fn(),
  flush: vi.fn().mockResolvedValue(true),
  processors: [] as ((event: Record<string, unknown>) => unknown)[],
}))
vi.mock('next/server', () => ({
  after: (callback: () => Promise<void>) => deferred.push(callback),
}))
vi.mock('@sentry/nextjs', () => ({
  captureMessage: capture,
  flush,
  withScope: (callback: (scope: unknown) => void) =>
    callback({
      addEventProcessor: (processor: (event: Record<string, unknown>) => unknown) =>
        processors.push(processor),
    }),
}))

const violation = {
  'document-uri': 'https://ketris.test/pt/login?token=private',
  'effective-directive': 'script-src-elem',
  'blocked-uri': 'https://untrusted.test/script.js?private=value',
  'script-sample': 'private code',
  disposition: 'report',
}

function request(payload: unknown, contentType = 'application/csp-report', headers = {}) {
  return new Request('https://ketris.test/api/security/csp-report', {
    method: 'POST',
    headers: { 'content-type': contentType, ...headers },
    body: JSON.stringify(payload),
  })
}

describe('CSP report collection', () => {
  let collect: typeof import('../csp-report').collectCspReport
  let log: ReturnType<typeof vi.spyOn>
  beforeEach(async () => {
    vi.resetModules()
    vi.clearAllMocks()
    flush.mockResolvedValue(true)
    deferred.length = 0
    processors.length = 0
    log = vi.spyOn(console, 'info').mockImplementation(() => {})
    collect = (await import('../csp-report')).collectCspReport
  })
  afterEach(() => vi.restoreAllMocks())

  it('accepts legacy browser reports and emits only bounded, sanitized labels', async () => {
    const response = await collect(request({ 'csp-report': violation }))
    expect(response.status).toBe(204)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(capture).not.toHaveBeenCalled()
    await deferred[0]()
    const summary: CspViolation = {
      directive: 'script-src-elem',
      source: 'external',
      area: 'login',
      disposition: 'report',
    }
    expect(log).toHaveBeenCalledWith('security.csp_violation', JSON.stringify(summary))
    const event = processors[0]({
      event_id: 'id',
      request: { headers: { cookie: 'private' } },
      user: { email: 'private' },
      breadcrumbs: ['private'],
      extra: violation,
    })
    expect(event).toMatchObject({ message: 'security.csp_violation', tags: summary })
    expect(JSON.stringify(event)).not.toMatch(/private|untrusted|token|cookie/)
  })

  it('accepts Reporting API batches and ignores unrelated report types', async () => {
    const response = await collect(
      request(
        [
          {
            type: 'csp-violation',
            body: {
              documentURL: 'https://ketris.test/pt/dashboard',
              effectiveDirective: 'connect-src',
              blockedURL: 'https://external.test',
              disposition: 'report',
            },
          },
          { type: 'network-error', body: violation },
        ],
        'application/reports+json',
      ),
    )
    expect(response.status).toBe(204)
    await deferred[0]()
    expect(log).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith(
      'security.csp_violation',
      expect.stringContaining('"area":"dashboard"'),
    )
  })

  it.each([
    { ...violation, 'document-uri': 'https://ketris.test/pt/face_check/verify/private' },
    { ...violation, 'document-uri': 'https://other.test/pt/login' },
    { ...violation, 'effective-directive': 'private-value' },
  ])(
    'does not collect private face-check pages, foreign documents or unknown directives',
    async (report) => {
      expect((await collect(request({ 'csp-report': report }))).status).toBe(204)
      expect(deferred).toHaveLength(0)
    },
  )

  it('deduplicates the same sanitized violation for one minute', async () => {
    await collect(request({ 'csp-report': violation }))
    await collect(request({ 'csp-report': violation }))
    expect(deferred).toHaveLength(1)
  })

  it('rejects unsupported media types and bodies over 8 KiB', async () => {
    expect((await collect(request({}, 'text/plain'))).status).toBe(415)
    expect((await collect(request({ content: 'x'.repeat(8192) }))).status).toBe(413)
    expect(
      (await collect(request({}, 'application/json', { 'content-length': '8193' }))).status,
    ).toBe(413)
  })

  it('rejects invalid JSON and bounds the request budget without using the database', async () => {
    const invalid = new Request('https://ketris.test/api/security/csp-report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    })
    expect((await collect(invalid)).status).toBe(400)
    for (let index = 0; index < 59; index++) expect((await collect(request({}))).status).toBe(204)
    expect((await collect(request({}))).status).toBe(429)
  })
})
