import { QueryClientProvider, useMutation, type QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { SnackbarProvider } from 'notistack'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MutationErrorSnackbar } from '@shared/components/providers/MutationErrorSnackbar'
import {
  makeQueryClient,
  queryRetryDelay,
  shouldReportError,
  shouldRetryQuery,
} from '@shared/lib/query/query-client'

function httpError(status: number, headers: Record<string, string> = {}) {
  return Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, headers, data: {} },
  })
}

const clients: QueryClient[] = []
function client(reportError = vi.fn()) {
  const created = makeQueryClient({ reportError })
  clients.push(created)
  return created
}

afterEach(() => {
  clients.splice(0).forEach((created) => created.clear())
  vi.useRealTimers()
})

describe('makeQueryClient retry policy', () => {
  it.each([401, 403, 404, 422, 429])('does not repeat a query answered with %i', async (status) => {
    const queryFn = vi.fn().mockRejectedValue(httpError(status))

    await expect(client().fetchQuery({ queryKey: ['x', status], queryFn })).rejects.toThrow()

    expect(queryFn).toHaveBeenCalledTimes(1)
  })

  it('repeats a query that got no response (network drop or timeout)', () => {
    const networkError = Object.assign(new Error('Network Error'), {
      isAxiosError: true,
      code: 'ERR_NETWORK',
    })

    expect(shouldRetryQuery(0, networkError)).toBe(true)
    expect(shouldRetryQuery(2, networkError)).toBe(false)
  })

  it('does not repeat while authentication is unavailable or after a cancellation', () => {
    const authUnavailable = Object.assign(new Error('AUTH_UNAVAILABLE'), {
      isAxiosError: true,
      code: 'AUTH_UNAVAILABLE',
    })
    const cancelled = Object.assign(new Error('canceled'), {
      isAxiosError: true,
      __CANCEL__: true,
      code: 'ERR_CANCELED',
    })

    expect(shouldRetryQuery(0, authUnavailable)).toBe(false)
    expect(shouldRetryQuery(0, cancelled)).toBe(false)
  })

  it('repeats a query answered with 500, at most twice', async () => {
    vi.useFakeTimers()
    const queryFn = vi.fn().mockRejectedValue(httpError(500))

    const result = client()
      .fetchQuery({ queryKey: ['x', 500], queryFn })
      .catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(await result).toBeInstanceOf(Error)
    expect(queryFn).toHaveBeenCalledTimes(3)
  })

  it('waits for Retry-After before retrying, capped at 30 s', () => {
    expect(queryRetryDelay(0, httpError(503, { 'retry-after': '5' }))).toBe(5_000)
    expect(queryRetryDelay(0, httpError(503, { 'retry-after': '120' }))).toBe(30_000)
    expect(queryRetryDelay(0, httpError(500))).toBe(1_000)
    expect(queryRetryDelay(1, httpError(500))).toBe(2_000)
    expect(queryRetryDelay(0, httpError(503, { 'retry-after': '0' }))).toBe(1_000)
  })
})

describe('makeQueryClient error reporting', () => {
  it('reports server errors to telemetry and leaves 4xx out', async () => {
    const reportError = vi.fn()
    const queries = client(reportError)

    await queries
      .fetchQuery({
        queryKey: ['contracts', 'list'],
        queryFn: () => Promise.reject(httpError(404)),
      })
      .catch(() => undefined)
    expect(reportError).not.toHaveBeenCalled()

    await queries
      .fetchQuery({
        queryKey: ['contracts', 'detail'],
        queryFn: () => Promise.reject(httpError(501)),
        retry: false,
      })
      .catch(() => undefined)
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
      source: 'query',
      module: 'contracts',
    })
  })

  it('leaves out Face Check 4xx and network drops and reports its server errors', () => {
    const faceCheckError = (status: number) =>
      Object.assign(new Error('Face Check request failed'), { code: 'X', status })

    expect(shouldReportError(faceCheckError(403))).toBe(false)
    expect(shouldReportError(faceCheckError(410))).toBe(false)
    expect(shouldReportError(faceCheckError(0))).toBe(false)
    expect(shouldReportError(faceCheckError(500))).toBe(true)
    expect(shouldReportError(new TypeError('x is undefined'))).toBe(true)
  })
})

function FailingMutation({ errorToast }: { errorToast?: boolean }) {
  const mutation = useMutation({
    mutationKey: ['contacts', 'archive'],
    mutationFn: () => Promise.reject(httpError(429, { 'retry-after': '20' })),
    ...(errorToast === undefined ? {} : { meta: { errorToast } }),
  })
  return (
    <button type="button" onClick={() => mutation.mutate()}>
      salvar
    </button>
  )
}

function renderMutation(errorToast?: boolean) {
  return render(
    <QueryClientProvider client={client()}>
      <SnackbarProvider>
        <MutationErrorSnackbar />
        <FailingMutation errorToast={errorToast} />
      </SnackbarProvider>
    </QueryClientProvider>,
  )
}

describe('MutationErrorSnackbar', () => {
  it('shows a snackbar for a failed mutation that opted in through meta', async () => {
    renderMutation(true)

    act(() => screen.getByRole('button', { name: 'salvar' }).click())

    expect(
      await screen.findByText('Muitas requisições em pouco tempo. Tente novamente em 20 s.'),
    ).toBeInTheDocument()
  })

  it('stays quiet for mutations that handle their own errors', async () => {
    renderMutation()

    act(() => screen.getByRole('button', { name: 'salvar' }).click())

    await waitFor(() => expect(screen.queryByText(/Muitas requisições/)).not.toBeInTheDocument())
  })
})
