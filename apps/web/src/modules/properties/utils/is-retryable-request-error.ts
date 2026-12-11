import axios from 'axios'

/** Network failures, rate limits and server errors may pass on a new attempt; other 4xx will not. */
export function isRetryableRequestError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || !error.response) return true
  const { status } = error.response
  return status === 429 || status >= 500
}
