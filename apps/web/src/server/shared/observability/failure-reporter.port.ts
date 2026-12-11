export type FailureDetails = Record<string, string | number | boolean>

export interface FailureReport {
  module: string
  operation: string
  error: unknown
  details?: FailureDetails
}

export interface FailureReporter {
  report(failure: FailureReport): void
}
