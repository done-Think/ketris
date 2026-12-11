import { describeFailure } from '@server/shared/observability/describe-failure'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'
import { instagramFailureDetails } from '../domain/errors'

export function reportInstagramFailure(operation: string, error: unknown) {
  console.error(`[instagram] ${operation} failed.`, describeFailure(error))
  failureReporter.report({
    module: 'instagram',
    operation,
    error,
    details: instagramFailureDetails(error),
  })
}
