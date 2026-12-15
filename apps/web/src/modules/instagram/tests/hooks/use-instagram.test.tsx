import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, TestProviders } from '@/test/render'
import { useInstagramConnection, useInstagramPublications } from '../../hooks/use-instagram'
import { instagramActivePollingMs } from '../../utils/instagram-polling'
import type { InstagramPublicationState } from '../../types/instagram'

const mocks = vi.hoisted(() => ({ connection: vi.fn(), publications: vi.fn() }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { tenantId: 'tenant-1', role: 'AGENT', user: { id: 'agent-1' } },
  }),
}))
vi.mock('../../services/instagram-service', () => ({
  instagramService: { connection: mocks.connection, publications: mocks.publications },
}))

const activeJob: InstagramPublicationState = {
  id: 'job-1',
  propertyId: 'property-1',
  accountId: 'account-1',
  status: 'PUBLISHING',
  permalink: null,
  errorCode: null,
  createdAt: '2026-12-11T12:00:00.000Z',
}

function wrapperFor(client = createTestQueryClient()) {
  return {
    client,
    wrapper: ({ children }: { children: ReactNode }) => (
      <TestProviders client={client}>{children}</TestProviders>
    ),
  }
}

beforeEach(() => {
  mocks.connection.mockReset().mockResolvedValue({ configured: true, connected: true })
  mocks.publications.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('Instagram queries', () => {
  it('stores the connection under the session scope', async () => {
    const { client, wrapper } = wrapperFor()
    const { result } = renderHook(() => useInstagramConnection(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const [query] = client.getQueryCache().getAll()
    expect(query.queryKey).toEqual(['instagram-connection', 'tenant-1', 'agent-1', 'AGENT'])
    expect(query.meta).toEqual({ scope: ['tenant-1', 'agent-1', 'AGENT'] })
  })

  it('stores the publications under the session scope and the property', async () => {
    mocks.publications.mockResolvedValue({ publications: [] })
    const { client, wrapper } = wrapperFor()
    const { result } = renderHook(() => useInstagramPublications('property-1', true), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.getQueryCache().getAll()[0].queryKey).toEqual([
      'instagram-publications',
      'tenant-1',
      'agent-1',
      'AGENT',
      'property-1',
    ])
  })

  it('stops polling the publications after a request fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mocks.publications
      .mockResolvedValueOnce({ publications: [activeJob] })
      .mockRejectedValue(new Error('server unavailable'))
    const { wrapper } = wrapperFor()
    const { result } = renderHook(() => useInstagramPublications('property-1', true), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    await act(() => vi.advanceTimersByTimeAsync(instagramActivePollingMs))
    await waitFor(() => expect(result.current.isError).toBe(true))
    await act(() => vi.advanceTimersByTimeAsync(instagramActivePollingMs * 4))
    expect(mocks.publications).toHaveBeenCalledTimes(2)
  })
})
