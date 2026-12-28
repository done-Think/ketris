export type FailureDetails = Record<string, string | number | boolean>

export type FailureLevel = 'error' | 'warning'

export interface FailureReport {
  module: string
  operation: string
  level?: FailureLevel
  error: unknown
  details?: FailureDetails
}

export interface FailureReporter {
  report(failure: FailureReport): void
}
