import axios from 'axios'

export function isRetryableRequestError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || !error.response) return true
  const { status } = error.response
  return status === 429 || status >= 500
}
