export interface ReviewReporterKeys {
  keyOf(clientAddress: string): string
}

export interface ReviewReportLimiter {
  consume(reporterKey: string): Promise<boolean>
}
