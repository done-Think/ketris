import { after } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { FailureThrottle } from '@server/shared/observability/failure-throttle'
import type { CspViolation } from './types/csp-report.types'

const maxBytes = 8192
const throttle = new FailureThrottle()
const directives = new Set([
  'default-src',
  'script-src',
  'script-src-elem',
  'script-src-attr',
  'style-src',
  'style-src-elem',
  'style-src-attr',
  'connect-src',
  'img-src',
  'font-src',
  'worker-src',
  'child-src',
  'frame-src',
  'frame-ancestors',
  'media-src',
  'object-src',
  'base-uri',
  'form-action',
])
let budget = { start: Date.now(), remaining: 60 }

function result(status: number) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function sanitize(value: unknown, base: URL): CspViolation | null {
  const report = record(value)
  const directive = report['effective-directive'] ?? report.effectiveDirective
  if (typeof directive !== 'string' || !directives.has(directive)) return null
  const document = report['document-uri'] ?? report.documentURL
  if (typeof document !== 'string') return null
  let url: URL
  try {
    url = new URL(document)
  } catch {
    return null
  }
  if (url.origin !== base.origin || /face[_-]?check/i.test(url.pathname)) return null
  const blocked = report['blocked-uri'] ?? report.blockedURL
  let source = 'other'
  if (typeof blocked === 'string') {
    if (['inline', 'eval', 'data', 'blob'].includes(blocked)) source = blocked
    else {
      try {
        const target = new URL(blocked, base)
        source =
          target.origin === base.origin
            ? 'same-origin'
            : ['http:', 'https:'].includes(target.protocol)
              ? 'external'
              : ['data:', 'blob:'].includes(target.protocol)
                ? target.protocol.slice(0, -1)
                : 'other'
      } catch {}
    }
  }
  const segments = url.pathname.split('/')
  return {
    directive,
    source,
    area: segments.includes('dashboard')
      ? 'dashboard'
      : segments.includes('login')
        ? 'login'
        : 'public',
    disposition: report.disposition === 'enforce' ? 'enforce' : 'report',
  }
}

async function readReport(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) throw new Error('INVALID_REPORT')
  const chunks: Uint8Array[] = []
  let size = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('REPORT_TIMEOUT')), 2000)
  })
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), deadline])
      if (done) break
      size += value.byteLength
      if (size > maxBytes) throw new Error('REPORT_TOO_LARGE')
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } finally {
    clearTimeout(timer)
    void reader.cancel().catch(() => {})
  }
}

export async function collectCspReport(request: Request) {
  if (Date.now() - budget.start >= 60_000) budget = { start: Date.now(), remaining: 60 }
  if (budget.remaining-- <= 0) return result(429)
  const contentType = request.headers.get('content-type')?.split(';')[0].trim()
  if (
    !['application/csp-report', 'application/reports+json', 'application/json'].includes(
      contentType ?? '',
    )
  )
    return result(415)
  if (Number(request.headers.get('content-length')) > maxBytes) return result(413)
  let payload: unknown
  try {
    payload = await readReport(request)
  } catch (error) {
    return result(error instanceof Error && error.message === 'REPORT_TOO_LARGE' ? 413 : 400)
  }
  const reports = Array.isArray(payload)
    ? payload
        .filter((item) => record(item).type === 'csp-violation')
        .slice(0, 8)
        .map((item) => record(item).body)
    : [record(payload)['csp-report']]
  const violations = reports
    .map((value) => sanitize(value, new URL(request.url)))
    .filter((value): value is CspViolation => value !== null)
    .filter((value) => throttle.allows(JSON.stringify(value)))
  if (violations.length)
    after(async () => {
      for (const violation of violations) {
        console.info('security.csp_violation', JSON.stringify(violation))
        try {
          Sentry.withScope((scope) => {
            scope.addEventProcessor((event) => ({
              event_id: event.event_id,
              timestamp: event.timestamp,
              platform: 'node',
              level: 'warning',
              message: 'security.csp_violation',
              tags: { ...violation, module: 'security' },
              fingerprint: [
                'security.csp_violation',
                violation.directive,
                violation.source,
                violation.area,
              ],
            }))
            Sentry.captureMessage('security.csp_violation', 'warning')
          })
        } catch {}
      }
      await Sentry.flush(2000).catch(() => false)
    })
  return result(204)
}
