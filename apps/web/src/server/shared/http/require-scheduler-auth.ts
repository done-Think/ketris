import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

export const MIN_SCHEDULER_SECRET_BYTES = 32

const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}

export interface SchedulerAuthOptions {
  // Name of the environment variable holding this job's secret. There is deliberately no fallback to
  // another job's secret: sharing one would let a leak (or a rotation) of it reach unrelated jobs.
  secretEnv: string
  // Error code returned when the secret is missing or too short, so each job keeps its own contract.
  notConfiguredCode: string
}

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

// Authenticates a scheduler (GitHub Actions, Vercel Cron) calling a worker route. Returns a ready
// response when the call must be refused, or null when it may proceed.
export function requireSchedulerAuth(
  request: Request,
  { secretEnv, notConfiguredCode }: SchedulerAuthOptions,
): NextResponse | null {
  const secret = process.env[secretEnv]
  if (!secret || Buffer.byteLength(secret) < MIN_SCHEDULER_SECRET_BYTES)
    return NextResponse.json(
      { error: { code: notConfiguredCode } },
      { status: 503, headers: responseHeaders },
    )
  const actual = request.headers.get('authorization') ?? ''
  if (!timingSafeEqual(digest(actual), digest(`Bearer ${secret}`)))
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED' } },
      { status: 401, headers: responseHeaders },
    )
  return null
}

export const schedulerResponseHeaders = responseHeaders
