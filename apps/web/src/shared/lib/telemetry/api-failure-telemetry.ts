import { isAxiosError } from 'axios'

import { withSentry } from '@shared/lib/telemetry/browser-sentry'
import { parseApiErrorBody } from '@shared/utils/api-error'

export interface ApiFailureContext {
  source: 'query' | 'mutation'
  /** First segment of the query/mutation key, e.g. "contracts". Never ids or user data. */
  module: string
}

const message = 'api.request_failed'
const sensitiveEventFields = ['request', 'user', 'breadcrumbs', 'extra'] as const

export function httpStatusOf(error: unknown): number | undefined {
  if (isAxiosError(error)) return error.response?.status
  if (error instanceof Error && 'status' in error && typeof error.status === 'number')
    return error.status
  return undefined
}

export function reportApiFailure(error: unknown, context: ApiFailureContext): void {
  const status = httpStatusOf(error)
  const code = isAxiosError(error)
    ? readApiCode(error.response?.data)
    : error instanceof Error
      ? error.name
      : 'UNKNOWN'

  const statusTag = status ? String(status) : 'none'

  withSentry((Sentry) =>
    Sentry.withScope((scope) => {
      // One Sentry issue per module/source/status/code instead of a single bucket for everything.
      scope.setFingerprint([message, context.module, context.source, statusTag, code])
      // Keep release, environment and SDK data; drop what may carry tokens or personal data
      // (URL and query string, user, request breadcrumbs, extras with bodies).
      scope.addEventProcessor((event) => {
        const kept = { ...event }
        for (const field of sensitiveEventFields) delete kept[field]
        return {
          ...kept,
          level: 'error',
          tags: { source: context.source, module: context.module, status: statusTag, code },
        }
      })
      // An HTTP failure is described by its status and code. Anything else is a bug in a query or
      // mutation function, and its stack trace is what makes it debuggable.
      if (isAxiosError(error)) Sentry.captureMessage(message, 'error')
      else Sentry.captureException(error)
    }),
  )
}

function readApiCode(data: unknown): string {
  return parseApiErrorBody(data)?.code ?? 'NO_CODE'
}
