import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  useContractReview,
  useContractReviewPrompts,
  useSaveContractReview,
} from '../../hooks/use-contract-review'
import { contractsService } from '../../services/contracts-service'

const auth = vi.hoisted(() => ({ id: 'user-1', role: 'RENTER', accountType: 'AGENCY' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: {
      tenantId: 'tenant-1',
      user: { id: auth.id },
      role: auth.role,
      accountType: auth.accountType,
    },
    status: 'authenticated',
  }),
}))
vi.mock('../../services/contracts-service', () => ({
  contractsService: {
    getReview: vi.fn(),
    rateContract: vi.fn(),
    updateReview: vi.fn(),
    reviewPrompts: vi.fn(),
  },
}))

const payload = { scores: [{ criterion: 'OVERALL' as const, score: 4 }], comment: null }

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe('contract review hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.id = 'user-1'
    auth.role = 'RENTER'
    auth.accountType = 'AGENCY'
    vi.mocked(contractsService.getReview).mockResolvedValue(
      {} as Awaited<ReturnType<typeof contractsService.getReview>>,
    )
    vi.mocked(contractsService.reviewPrompts).mockResolvedValue([])
  })

  it('loads the review and the prompts for a renter, again for another person', async () => {
    const { wrapper, client } = setup()
    const { result, rerender } = renderHook(
      () => ({ review: useContractReview('contract-1'), prompts: useContractReviewPrompts() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.review.isSuccess).toBe(true))
    expect(contractsService.getReview).toHaveBeenCalledWith('contract-1')
    expect(contractsService.reviewPrompts).toHaveBeenCalledTimes(1)

    auth.id = 'user-2'
    rerender()
    await waitFor(() => expect(contractsService.getReview).toHaveBeenCalledTimes(2))
    expect(contractsService.reviewPrompts).toHaveBeenCalledTimes(2)
    client.clear()
  })

  it('does not ask the server when the agency staff opens the contract', async () => {
    auth.role = 'AGENT'
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ review: useContractReview('contract-1'), prompts: useContractReviewPrompts() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.review.fetchStatus).toBe('idle'))
    expect(contractsService.getReview).not.toHaveBeenCalled()
    expect(contractsService.reviewPrompts).not.toHaveBeenCalled()
  })

  it('creates or updates by mode and refreshes the review and the prompts, even on failure', async () => {
    const { wrapper, client } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useSaveContractReview('contract-1'), { wrapper })

    await act(() => result.current.mutateAsync({ mode: 'create', payload }))
    expect(contractsService.rateContract).toHaveBeenCalledWith('contract-1', payload)
    expect(contractsService.updateReview).not.toHaveBeenCalled()

    vi.mocked(contractsService.updateReview).mockRejectedValue(new Error('closed'))
    await act(() => result.current.mutateAsync({ mode: 'update', payload }).catch(() => undefined))
    expect(contractsService.updateReview).toHaveBeenCalledWith('contract-1', payload)
    expect(invalidate).toHaveBeenCalledTimes(4)
  })
})
