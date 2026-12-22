import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  useMaintenanceTicketReview,
  useSaveMaintenanceTicketReview,
} from '../../hooks/use-maintenance-review'
import { useMaintenanceProviderReviews } from '../../hooks/use-maintenance-providers'
import { maintenanceService } from '../../services/maintenance-service'

const auth = vi.hoisted(() => ({ id: 'user-1', role: 'OWNER' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { tenantId: 'tenant-1', user: { id: auth.id }, role: auth.role },
    status: 'authenticated',
  }),
}))
vi.mock('../../services/maintenance-service', () => ({
  maintenanceService: {
    getReview: vi.fn(),
    rateTicket: vi.fn(),
    updateReview: vi.fn(),
    getProviderReviews: vi.fn(),
  },
}))

const status = { criteria: ['QUALITY'], reviewableUntil: null, canReview: false, review: null }
const payload = { scores: [{ criterion: 'QUALITY' as const, score: 4 }], comment: null }

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe('maintenance review hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.id = 'user-1'
    auth.role = 'OWNER'
    vi.mocked(maintenanceService.getReview).mockResolvedValue(
      status as Awaited<ReturnType<typeof maintenanceService.getReview>>,
    )
  })

  it('does not reuse the review status across users or roles', async () => {
    const { wrapper, client } = setup()
    const { result, rerender } = renderHook(() => useMaintenanceTicketReview('ticket-1'), {
      wrapper,
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    auth.role = 'RENTER'
    rerender()
    await waitFor(() => expect(maintenanceService.getReview).toHaveBeenCalledTimes(2))
    auth.id = 'user-2'
    rerender()
    await waitFor(() => expect(maintenanceService.getReview).toHaveBeenCalledTimes(3))
    expect(maintenanceService.getReview).toHaveBeenCalledWith('ticket-1')
    client.clear()
  })

  it('creates or updates by mode and refreshes the review and the provider ratings, even on failure', async () => {
    const { wrapper, client } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useSaveMaintenanceTicketReview('ticket-1'), { wrapper })

    await act(() => result.current.mutateAsync({ mode: 'create', payload }))
    expect(maintenanceService.rateTicket).toHaveBeenCalledWith('ticket-1', payload)
    expect(maintenanceService.updateReview).not.toHaveBeenCalled()

    vi.mocked(maintenanceService.updateReview).mockRejectedValue(new Error('closed'))
    await act(() => result.current.mutateAsync({ mode: 'update', payload }).catch(() => undefined))
    expect(maintenanceService.updateReview).toHaveBeenCalledWith('ticket-1', payload)

    expect(invalidate).toHaveBeenCalledTimes(4)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['maintenance', 'tenant-1', 'detail', 'ticket-1', 'review'],
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['maintenance-providers'] })
    client.clear()
  })

  it('keeps provider ratings per tenant user and role, under the provider keys refreshed after a rating', async () => {
    vi.mocked(maintenanceService.getProviderReviews).mockResolvedValue(
      {} as Awaited<ReturnType<typeof maintenanceService.getProviderReviews>>,
    )
    const { wrapper, client } = setup()
    const { result, rerender } = renderHook(() => useMaintenanceProviderReviews('provider-1'), {
      wrapper,
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(
      client.getQueryCache().find({
        queryKey: ['maintenance-providers', 'tenant-1', 'reviews', 'provider-1', 'user-1', 'OWNER'],
      }),
    ).toBeDefined()
    auth.role = 'AGENT'
    rerender()
    await waitFor(() => expect(maintenanceService.getProviderReviews).toHaveBeenCalledTimes(2))
    expect(maintenanceService.getProviderReviews).toHaveBeenCalledWith('provider-1')
    client.clear()
  })
})
