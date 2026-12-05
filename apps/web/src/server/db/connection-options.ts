export const databasePoolOptions = {
  max: 3,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
  statement_timeout: 10_000,
  application_name: 'ketris-web',
} as const

export const readTransactionOptions = {
  isolationLevel: 'RepeatableRead',
  maxWait: 10_000,
  timeout: 10_000,
} as const
