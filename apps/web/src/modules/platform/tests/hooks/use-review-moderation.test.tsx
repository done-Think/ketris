import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { platformQueryKeys } from '../../config/platform-query-keys'
import { usePlatformActor } from '../../hooks/use-platform-actor'
import {
  useDecideReviewModeration,
  useReviewModerationQueue,
  useReviewModerationSummary,
} from '../../hooks/use-review-moderation'
import { useReviewModerationFilters } from '../../hooks/use-review-moderation-filters'
import { reviewModerationService } from '../../services/review-moderation-service'
import { moderationQueuePageFixture } from '../fixtures/review-moderation'

const mocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  search: new URLSearchParams(),
  replace: vi.fn(),
}))

vi.mock('next-auth/react', () => ({ useSession: mocks.useSession }))
vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.search }))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }))
vi.mock('../../services/review-moderation-service', () => ({
  reviewModerationService: { list: vi.fn(), summary: vi.fn(), detail: vi.fn(), decide: vi.fn() },
}))

function signIn(platformRole: string) {
  mocks.useSession.mockReturnValue({
    data: { scope: 'platform', platformRole, accessToken: 'token', user: { id: 'admin-1' } },
    status: 'authenticated',
  })
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, wrapper: Wrapper }
}

const query = { status: 'pending', page: 1, pageSize: 10 } as const

beforeEach(() => {
  vi.clearAllMocks()
  mocks.search = new URLSearchParams()
  vi.mocked(reviewModerationService.list).mockResolvedValue(moderationQueuePageFixture([]))
  vi.mocked(reviewModerationService.summary).mockResolvedValue({ pending: 2 })
})

describe('review moderation queries', () => {
  it.each(['ADMIN', 'ADMIN_AGENT'])(
    'lets %s read the queue and the pending count',
    async (role) => {
      signIn(role)
      const { wrapper } = setup()

      const queue = renderHook(() => useReviewModerationQueue(query), { wrapper })
      const summary = renderHook(() => useReviewModerationSummary(), { wrapper })

      await waitFor(() => expect(summary.result.current.data).toEqual({ pending: 2 }))
      await waitFor(() => expect(queue.result.current.isSuccess).toBe(true))
      expect(reviewModerationService.list).toHaveBeenCalledWith(query)
    },
  )

  it('never asks the API for the queue for a platform agent', () => {
    signIn('AGENT')
    const { wrapper } = setup()

    renderHook(() => useReviewModerationQueue(query), { wrapper })
    renderHook(() => useReviewModerationSummary(), { wrapper })
    const actor = renderHook(() => usePlatformActor())

    expect(actor.result.current.canModerateReviews).toBe(false)
    expect(reviewModerationService.list).not.toHaveBeenCalled()
    expect(reviewModerationService.summary).not.toHaveBeenCalled()
  })

  it('refreshes the queue, the count and the detail after a decision', async () => {
    signIn('ADMIN')
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'APPROVED',
    })
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useDecideReviewModeration(), { wrapper })
    const payload = { action: 'APPROVE' as const, reason: 'NO_VIOLATION' as const, note: null }

    await act(() => result.current.mutateAsync({ reviewId: 'review-1', payload }))

    expect(reviewModerationService.decide).toHaveBeenCalledWith('review-1', payload)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: platformQueryKeys.reviewModeration(['admin-1', 'ADMIN']),
    })
  })
})

describe('useReviewModerationFilters', () => {
  it('keeps the tab and the page in the URL, leaving the defaults out', () => {
    mocks.search = new URLSearchParams('status=decided&page=3')
    const { result } = renderHook(() => useReviewModerationFilters())
    expect(result.current).toMatchObject({ tab: 'decided', page: 3 })

    act(() => result.current.setTab('pending'))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      { pathname: '/platform/reviews', query: {} },
      { scroll: false },
    )

    act(() => result.current.setPage(2))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      { pathname: '/platform/reviews', query: { status: 'decided', page: '2' } },
      { scroll: false },
    )
  })
})
