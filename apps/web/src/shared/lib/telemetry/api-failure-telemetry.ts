import * as Sentry from '@sentry/nextjs'
import { isAxiosError } from 'axios'

export interface ApiFailureContext {
  source: 'query' | 'mutation'
  /** First segment of the query/mutation key, e.g. "contracts". Never ids or user data. */
  module: string
}

const message = 'api.request_failed'

export function reportApiFailure(error: unknown, context: ApiFailureContext): void {
  const status = isAxiosError(error) ? error.response?.status : undefined
  const code = isAxiosError(error)
    ? readApiCode(error.response?.data)
    : error instanceof Error
      ? error.name
      : 'UNKNOWN'

  Sentry.withScope((scope) => {
    // Strict allowlist: URLs, bodies, headers and breadcrumbs may carry tokens or personal data.
    scope.addEventProcessor((event) => ({
      event_id: event.event_id,
      timestamp: event.timestamp,
      platform: 'javascript',
      level: 'error',
      message,
      tags: {
        source: context.source,
        module: context.module,
        status: status ? String(status) : 'none',
        code,
      },
    }))
    Sentry.captureMessage(message, 'error')
  })
}

function readApiCode(data: unknown): string {
  const code = (data as { error?: { code?: unknown } } | undefined)?.error?.code
  return typeof code === 'string' ? code : 'NO_CODE'
}
