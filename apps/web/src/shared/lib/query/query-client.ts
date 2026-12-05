import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import axios from 'axios'

import {
  reportApiFailure,
  type ApiFailureContext,
} from '@shared/lib/telemetry/api-failure-telemetry'
import { describeApiError } from '@shared/utils/api-error'

import { trackUnmountedQueries } from './unmounted-queries'

export const MAX_QUERY_RETRIES = 2
const MIN_RETRY_DELAY_MS = 1_000
const MAX_RETRY_DELAY_MS = 30_000

export interface QueryClientOptions {
  reportError?: (error: unknown, context: ApiFailureContext) => void
}

/**
 * Repeats only transient failures: server errors and requests that got no response (network drop,
 * timeout). 4xx (including 429) are definitive answers; cancellations and the auth-unavailable
 * short circuit must not be repeated either.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_QUERY_RETRIES || axios.isCancel(error)) return false
  if (axios.isAxiosError(error) && !error.response) return error.code !== 'AUTH_UNAVAILABLE'
  const { status } = describeApiError(error)
  return status !== undefined && status >= 500
}

export function queryRetryDelay(attemptIndex: number, error: unknown): number {
  const { retryAfterSeconds } = describeApiError(error)
  const delay =
    retryAfterSeconds !== undefined ? retryAfterSeconds * 1000 : 1000 * 2 ** attemptIndex
  return Math.min(Math.max(delay, MIN_RETRY_DELAY_MS), MAX_RETRY_DELAY_MS)
}

/**
 * 4xx are expected answers and network/cancel errors are client conditions: none is a bug. Server
 * errors and non-HTTP exceptions (bugs in a query or mutation function) are reported.
 */
export function shouldReportError(error: unknown): boolean {
  if (axios.isCancel(error)) return false
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    return status !== undefined && status >= 500
  }
  return true
}

function moduleOf(key: readonly unknown[] | undefined): string {
  const first = key?.[0]
  return typeof first === 'string' ? first : 'unknown'
}

export function makeQueryClient({
  reportError = reportApiFailure,
}: QueryClientOptions = {}): QueryClient {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (shouldReportError(error))
          reportError(error, { source: 'query', module: moduleOf(query.queryKey) })
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (shouldReportError(error))
          reportError(error, { source: 'mutation', module: moduleOf(mutation.options.mutationKey) })
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        retry: shouldRetryQuery,
        retryDelay: queryRetryDelay,
        refetchOnWindowFocus: false,
      },
    },
  })
  // Lives as long as the client: one client per browser session (Providers).
  trackUnmountedQueries(client.getQueryCache())
  return client
}
