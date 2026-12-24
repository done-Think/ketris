import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDirectoryRatingFilters } from '../../hooks/use-directory-rating-filters'

const mocks = vi.hoisted(() => ({ search: new URLSearchParams(), replace: vi.fn() }))

vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.search }))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }))

describe('useDirectoryRatingFilters', () => {
  beforeEach(() => {
    mocks.search = new URLSearchParams()
    mocks.replace.mockReset()
  })

  it('reads the order and the minimum rating from the URL', () => {
    mocks.search = new URLSearchParams('sort=reviews&minRating=4')

    const { result } = renderHook(() => useDirectoryRatingFilters('/brokers'))

    expect(result.current.filters).toEqual({ sort: 'reviews', minRating: 4 })
  })

  it('falls back to the default for values typed by hand in the URL', () => {
    mocks.search = new URLSearchParams('sort=price&minRating=9')

    const { result } = renderHook(() => useDirectoryRatingFilters('/agencies'))

    expect(result.current.filters).toEqual({ sort: 'recent', minRating: null })
  })

  it('writes the filters in the URL and leaves the default order out', () => {
    mocks.search = new URLSearchParams('sort=rating')
    const { result } = renderHook(() => useDirectoryRatingFilters('/agencies'))

    act(() => result.current.setFilters({ minRating: 4 }))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      { pathname: '/agencies', query: { sort: 'rating', minRating: '4' } },
      { scroll: false },
    )

    act(() => result.current.setFilters({ sort: 'recent', minRating: null }))
    expect(mocks.replace).toHaveBeenLastCalledWith(
      { pathname: '/agencies', query: {} },
      { scroll: false },
    )
  })
})
