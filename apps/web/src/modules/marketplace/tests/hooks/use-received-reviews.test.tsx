import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { marketplaceQueryKeys } from '../../config/marketplace-query-keys'
import {
  usePublicReviewComments,
  useReportReviewComment,
} from '../../hooks/use-public-review-comments'
import {
  useDisputeReview,
  useReceivedReviews,
  useReplyToReview,
} from '../../hooks/use-received-reviews'
import { receivedReviewsService } from '../../services/received-reviews-service'
import { reviewCommentsService } from '../../services/review-comments-service'
import {
  publicReviewCommentFixture,
  publicReviewCommentsPageFixture,
  receivedReviewFixture,
  receivedReviewReplyFixture,
} from '../fixtures/review-moderation'

const actor = vi.hoisted(() => ({
  key: ['tenant-1', 'user-1', 'OWNER'] as readonly [string, string, string],
}))
vi.mock('../../hooks/use-marketplace-actor-key', () => ({
  useMarketplaceActorKey: () => actor.key,
}))
vi.mock('../../services/received-reviews-service', () => ({
  receivedReviewsService: { list: vi.fn(), reply: vi.fn(), updateReply: vi.fn(), dispute: vi.fn() },
}))
vi.mock('../../services/review-comments-service', () => ({
  reviewCommentsService: { list: vi.fn(), report: vi.fn() },
}))

const query = { subject: 'agency', filter: 'all', page: 1, pageSize: 10 } as const

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, wrapper: Wrapper }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useReceivedReviews', () => {
  it('keeps the received reviews in the cache of the signed-in actor', async () => {
    const page = { items: [receivedReviewFixture()], page: 1, pageSize: 10, total: 1 }
    vi.mocked(receivedReviewsService.list).mockResolvedValue(page)
    const { client, wrapper } = setup()

    const { result } = renderHook(() => useReceivedReviews(query), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual(page))
    expect(receivedReviewsService.list).toHaveBeenCalledWith(query)
    expect(client.getQueryData(marketplaceQueryKeys.receivedReviews(actor.key, query))).toEqual(
      page,
    )
  })
})

describe('useReplyToReview', () => {
  it.each([
    ['create', 'reply'],
    ['update', 'updateReply'],
  ] as const)(
    'sends the %s and refreshes the panel and the public comments',
    async (mode, method) => {
      vi.mocked(receivedReviewsService[method]).mockResolvedValue(receivedReviewReplyFixture())
      const { client, wrapper } = setup()
      const invalidate = vi.spyOn(client, 'invalidateQueries')
      const { result } = renderHook(() => useReplyToReview(), { wrapper })

      await act(() =>
        result.current.mutateAsync({ reviewId: 'review-1', mode, payload: { body: 'Obrigado!' } }),
      )

      expect(receivedReviewsService[method]).toHaveBeenCalledWith('review-1', { body: 'Obrigado!' })
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: marketplaceQueryKeys.receivedReviewsAll(actor.key),
      })
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: marketplaceQueryKeys.reviewCommentsAll(),
      })
    },
  )
})

describe('useDisputeReview', () => {
  it('sends the removal request and refreshes the panel', async () => {
    vi.mocked(receivedReviewsService.dispute).mockResolvedValue(null)
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useDisputeReview(), { wrapper })
    const payload = { reason: 'FAKE' as const, details: 'Essa pessoa nunca foi cliente.' }

    await act(() => result.current.mutateAsync({ reviewId: 'review-1', payload }))

    expect(receivedReviewsService.dispute).toHaveBeenCalledWith('review-1', payload)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: marketplaceQueryKeys.receivedReviewsAll(actor.key),
    })
  })
})

describe('usePublicReviewComments', () => {
  it('loads five comments at a time until the total is reached', async () => {
    vi.mocked(reviewCommentsService.list)
      .mockResolvedValueOnce(
        publicReviewCommentsPageFixture([publicReviewCommentFixture()], { total: 6 }),
      )
      .mockResolvedValueOnce(
        publicReviewCommentsPageFixture([publicReviewCommentFixture({ id: 'review-6' })], {
          page: 2,
          total: 6,
        }),
      )
    const { wrapper } = setup()
    const { result } = renderHook(() => usePublicReviewComments('broker', 'broker-1'), {
      wrapper,
    })

    await waitFor(() => expect(result.current.hasNextPage).toBe(true))
    expect(reviewCommentsService.list).toHaveBeenCalledWith({
      subject: 'broker',
      profileId: 'broker-1',
      page: 1,
      pageSize: 5,
    })
    await act(() => result.current.fetchNextPage())
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    expect(reviewCommentsService.list).toHaveBeenLastCalledWith({
      subject: 'broker',
      profileId: 'broker-1',
      page: 2,
      pageSize: 5,
    })
    expect(result.current.hasNextPage).toBe(false)
  })

  it('reports a comment through the public endpoint', async () => {
    vi.mocked(reviewCommentsService.report).mockResolvedValue(undefined)
    const { wrapper } = setup()
    const { result } = renderHook(() => useReportReviewComment(), { wrapper })
    const payload = { reason: 'OFFENSIVE' as const, details: null }

    await act(() => result.current.mutateAsync({ reviewId: 'review-1', payload }))

    expect(reviewCommentsService.report).toHaveBeenCalledWith('review-1', payload)
  })
})
