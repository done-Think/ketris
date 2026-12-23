import * as Sentry from '@sentry/nextjs'

import { describeFailure } from './describe-failure'
import type { FailureReport, FailureReporter } from './failure-reporter.port'
import { FailureThrottle } from './failure-throttle'

export class SentryFailureReporter implements FailureReporter {
  private readonly throttle = new FailureThrottle()

  report({ module, operation, error, level = 'error', details = {} }: FailureReport): void {
    const { name, code } = describeFailure(error)
    if (!this.throttle.allows(`${module}:${operation}:${name}:${code}`)) return

    const message = level === 'warning' ? `${module}.${operation}` : `${module}.${operation}_failed`
    try {
      Sentry.withScope((scope) => {
        // Strict allowlist: recipients, tokens, error messages and request data never leave.
        scope.addEventProcessor((event) => ({
          event_id: event.event_id,
          timestamp: event.timestamp,
          platform: 'node',
          level,
          message,
          fingerprint: [module, operation, name, code],
          tags: {
            ...Object.fromEntries(
              Object.entries(details).map(([key, value]) => [key, String(value)]),
            ),
            module,
            operation,
            errorName: name,
            errorCode: code,
          },
        }))
        Sentry.captureMessage(message, level)
      })
    } catch {
      console.error(`[${module}] Failure report could not be sent.`)
    }
  }
}

export const failureReporter: FailureReporter = new SentryFailureReporter()
