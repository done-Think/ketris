import { after, NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import createMiddleware from 'next-intl/middleware'
import * as Sentry from '@sentry/nextjs'

import { routing } from './i18n/routing'
import { contentSecurityPolicy } from '@server/security/security-headers.mjs'
import { createRateLimitPolicy } from '@server/security/rate-limit'
import type { RateLimitPolicy, RateLimitResult } from '@server/security/types/rate-limit.types'
import { getAuthRateLimitKey } from '@server/security/client-key'
import { PostgresRateLimitStore } from '@server/security/postgres-rate-limit-store'
import { ApiReadRateLimiter } from '@server/security/api-read-rate-limit'
import { BatchedRateLimitStore } from '@server/security/batched-rate-limit-store'
import { validateApiContract } from '@server/shared/http/api-contract'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'
import { resolveRequestLocale } from '@server/shared/http/request-locale'
import { validationMessage } from '@server/shared/http/validation-messages'
import {
  API_CONTRACT_HEADER,
  API_CONTRACT_VERSION,
  requiresApiContract,
} from '@shared/config/api-contract'

const store = new BatchedRateLimitStore(new PostgresRateLimitStore(), {
  policyNames: new Set(['api']),
  batchSize: toPositiveInteger(process.env.API_RATE_LIMIT_BATCH_SIZE, 10),
})
const apiReadLimiter = new ApiReadRateLimiter(store)
const handleI18nRouting = createMiddleware(routing)
// Shareable root addresses negotiate locale without changing /@handle in the browser.
const handlePublicAddressRouting = createMiddleware({
  ...routing,
  localePrefix: 'never',
  alternateLinks: false,
})

const apiPolicy = createRateLimitPolicy(
  'api',
  toPositiveInteger(process.env.API_RATE_LIMIT_MAX, 300),
  toPositiveInteger(process.env.API_RATE_LIMIT_WINDOW_MS, 60_000),
)

const authPolicy = createRateLimitPolicy(
  'auth',
  toPositiveInteger(process.env.AUTH_RATE_LIMIT_MAX, 10),
  toPositiveInteger(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60_000),
)

const refreshPolicy = createRateLimitPolicy(
  'auth-refresh',
  toPositiveInteger(process.env.AUTH_REFRESH_RATE_LIMIT_MAX, 120),
  toPositiveInteger(process.env.AUTH_REFRESH_RATE_LIMIT_WINDOW_MS, 15 * 60_000),
)

// Recovery must remain available when login/callback/refresh attempts exhaust their quota.
// Its steps share one budget so switching endpoints cannot bypass the recovery limit.
const passwordRecoveryPolicy = createRateLimitPolicy(
  'auth-password-recovery',
  authPolicy.limit,
  authPolicy.windowMs,
)

const inquiryPolicy = createRateLimitPolicy(
  'marketplace-inquiry',
  toPositiveInteger(process.env.MARKETPLACE_INQUIRY_RATE_LIMIT_MAX, 5),
  toPositiveInteger(process.env.MARKETPLACE_INQUIRY_RATE_LIMIT_WINDOW_MS, 10 * 60_000),
)

const inquiryPathPattern = /^\/api\/marketplace\/properties\/[^/]+\/inquiries$/

const passwordRecoveryPaths = new Set([
  '/api/auth/reset-password',
  '/api/auth/password-reset-codes',
  '/api/auth/password-reset-codes/verify',
])

const refreshPaths = new Set(['/api/auth/refresh', '/api/platform/refresh'])

const authPaths = new Set([
  '/api/auth/login',
  '/api/auth/blocked-contact',
  '/api/platform/login',
  '/api/register',
  '/api/auth/email-verification-codes',
  '/api/auth/email-verification-codes/verify',
  '/api/auth/me/email-change',
  '/api/auth/me/email-change/verify',
  '/api/auth/email-change/verify',
  '/api/auth/me/password',
  '/api/team/invitations/accept',
])

export async function proxy(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith('/api')) {
    const nonce = randomBytes(16).toString('base64')
    const policy = contentSecurityPolicy(nonce)
    const headers = new Headers(request.headers)
    headers.set('x-nonce', nonce)
    headers.set('Content-Security-Policy', policy)
    headers.set('Content-Security-Policy-Report-Only', policy)
    const securedRequest = new NextRequest(request, { headers })
    const response = request.nextUrl.pathname.startsWith('/@')
      ? handlePublicAddressRouting(securedRequest)
      : handleI18nRouting(securedRequest)
    response.headers.set('Content-Security-Policy-Report-Only', policy)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }

  if (request.nextUrl.pathname.replace(/\/+$/, '') === '/api/security/csp-report')
    return NextResponse.next()

  const policy = selectPolicy(request.nextUrl.pathname)
  const locale = resolveRequestLocale(request)
  const startedAt = performance.now()
  let result: RateLimitResult
  let degraded = false
  try {
    const input = { key: getAuthRateLimitKey(request.headers), policy }
    if (policy === apiPolicy && ['GET', 'HEAD'].includes(request.method)) {
      const readResult = await apiReadLimiter.consume(input)
      result = readResult
      degraded = Boolean(readResult.degraded)
    } else {
      result = await store.consume(input)
    }
  } catch (error) {
    failureReporter.report({ module: 'rate_limit', operation: policy.name, error })
    after(() => Sentry.flush(2000))
    return NextResponse.json(
      {
        error: {
          code:
            policy === authPolicy || policy === passwordRecoveryPolicy || policy === refreshPolicy
              ? 'AUTH_RATE_LIMIT_UNAVAILABLE'
              : 'API_RATE_LIMIT_UNAVAILABLE',
          message: validationMessage(locale, 'rateLimitUnavailable'),
        },
      },
      {
        status: 503,
        headers: {
          'Retry-After': '60',
          'Cache-Control': 'no-store',
          'RateLimit-Limit': String(policy.limit),
          'RateLimit-Remaining': '0',
        },
      },
    )
  }
  const duration = performance.now() - startedAt
  if (!degraded) {
    after(async () => {
      await store.cleanupExpired()
    })
  }

  if (!result.allowed) {
    return withRateLimitHeaders(
      NextResponse.json(
        {
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: validationMessage(locale, 'rateLimitExceeded'),
          },
        },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      ),
      result,
      duration,
      degraded,
    )
  }

  const contractError = validateApiContract(request)
  const response = contractError ?? NextResponse.next()
  if (!contractError && requiresApiContract(request.nextUrl.pathname)) {
    response.headers.set(API_CONTRACT_HEADER, API_CONTRACT_VERSION)
    response.headers.append('Vary', API_CONTRACT_HEADER)
  }
  return withRateLimitHeaders(response, result, duration, degraded)
}

export const config = {
  matcher: ['/api/:path*', '/((?!api|_next|_vercel|.*\\..*).*)'],
}

function selectPolicy(pathname: string): RateLimitPolicy {
  let normalizedPathname = pathname
  try {
    normalizedPathname = decodeURIComponent(pathname)
  } catch {}
  normalizedPathname = normalizedPathname.replace(/\/+$/, '')

  if (inquiryPathPattern.test(normalizedPathname)) return inquiryPolicy
  if (passwordRecoveryPaths.has(normalizedPathname)) return passwordRecoveryPolicy
  if (refreshPaths.has(normalizedPathname)) return refreshPolicy

  return authPaths.has(normalizedPathname) ||
    normalizedPathname.startsWith('/api/auth/callback/') ||
    /^\/api\/auth\/users\/[^/]+\/email-change$/.test(normalizedPathname)
    ? authPolicy
    : apiPolicy
}

function withRateLimitHeaders(
  response: NextResponse,
  result: RateLimitResult,
  duration: number,
  degraded = false,
): NextResponse {
  if (degraded) {
    response.headers.set('X-RateLimit-Mode', 'local-fallback')
    response.headers.set('Cache-Control', 'no-store')
  }
  response.headers.append('Server-Timing', `rate-limit;dur=${duration.toFixed(2)}`)
  const releaseSha = process.env.KETRIS_RELEASE_SHA
  if (releaseSha && /^[a-f0-9]{40}$/.test(releaseSha)) {
    response.headers.set('X-Ketris-Release-Sha', releaseSha)
  }
  response.headers.set('RateLimit-Limit', String(result.limit))
  response.headers.set('RateLimit-Remaining', String(result.remaining))
  response.headers.set('RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)))

  if (!result.allowed) {
    response.headers.set('Retry-After', String(result.retryAfter))
  }

  return response
}

function toPositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value)

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback
  }

  return parsed
}
