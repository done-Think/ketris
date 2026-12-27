import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useReceivedReviewsFilters } from '../../hooks/use-received-reviews-filters'

const mocks = vi.hoisted(() => ({ search: new URLSearchParams(), replace: vi.fn() }))

vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.search }))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }))

describe('useReceivedReviewsFilters', () => {
  beforeEach(() => {
    mocks.search = new URLSearchParams()
    mocks.replace.mockReset()
  })

  it('reads the filter and the page from the URL, with defaults for hand-typed values', () => {
    mocks.search = new URLSearchParams('reviews=disputed&reviewsPage=2')
    const { result, rerender } = renderHook(() =>
      useReceivedReviewsFilters('/dashboard/public-profile'),
    )
    expect(result.current).toMatchObject({ filter: 'disputed', page: 2 })

    mocks.search = new URLSearchParams('reviews=hidden&reviewsPage=zero')
    rerender()
    expect(result.current).toMatchObject({ filter: 'all', page: 1 })
  })

  it('goes back to the first page when the filter changes and keeps the editor params', () => {
    mocks.search = new URLSearchParams('reviewsPage=3&preview=1')
    const { result } = renderHook(() =>
      useReceivedReviewsFilters('/dashboard/public-profile/agency'),
    )

    act(() => result.current.setFilter('unanswered'))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      {
        pathname: '/dashboard/public-profile/agency',
        query: { preview: '1', reviews: 'unanswered' },
      },
      { scroll: false },
    )

    act(() => result.current.setPage(4))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      { pathname: '/dashboard/public-profile/agency', query: { preview: '1', reviewsPage: '4' } },
      { scroll: false },
    )
  })
})
