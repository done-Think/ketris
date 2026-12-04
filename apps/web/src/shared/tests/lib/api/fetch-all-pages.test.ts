import { describe, expect, it, vi } from 'vitest'

import {
  fetchAllPages,
  MAX_PARALLEL_PAGE_REQUESTS,
  totalPagesOf,
} from '@shared/lib/api/fetch-all-pages'

function pagedSource(totalItems: number, pageSize: number) {
  let inFlight = 0
  let peak = 0
  const fetchPage = vi.fn(async (page: number) => {
    inFlight += 1
    peak = Math.max(peak, inFlight)
    await new Promise((resolve) => setTimeout(resolve, 5))
    inFlight -= 1
    const start = (page - 1) * pageSize
    const items = Array.from(
      { length: Math.max(0, Math.min(pageSize, totalItems - start)) },
      (_, index) => start + index,
    )
    return { items, totalPages: Math.ceil(totalItems / pageSize) }
  })
  return { fetchPage, peak: () => peak }
}

describe('fetchAllPages', () => {
  it('returns every item in page order', async () => {
    const source = pagedSource(250, 100)

    await expect(fetchAllPages(source.fetchPage)).resolves.toEqual(
      Array.from({ length: 250 }, (_, index) => index),
    )
    expect(source.fetchPage.mock.calls.map(([page]) => page).sort()).toEqual([1, 2, 3])
  })

  it('fetches pages 2..N in parallel, never more than the limit at once', async () => {
    const source = pagedSource(1_000, 100)

    await fetchAllPages(source.fetchPage)

    expect(source.fetchPage).toHaveBeenCalledTimes(10)
    expect(source.peak()).toBeGreaterThan(1)
    expect(source.peak()).toBeLessThanOrEqual(MAX_PARALLEL_PAGE_REQUESTS)
  })

  it('makes a single request when everything fits in the first page', async () => {
    const source = pagedSource(3, 100)

    await expect(fetchAllPages(source.fetchPage)).resolves.toEqual([0, 1, 2])
    expect(source.fetchPage).toHaveBeenCalledTimes(1)
  })

  it('fails when any page fails, instead of returning a partial list', async () => {
    const fetchPage = vi.fn(async (page: number) => {
      if (page === 3) throw new Error('HTTP 500')
      return { items: [page], totalPages: 4 }
    })

    await expect(fetchAllPages(fetchPage)).rejects.toThrow('HTTP 500')
  })
})

describe('fetchAllPages stopping early', () => {
  it('stops requesting pages once one page fails, to spare the rate limit', async () => {
    const fetchPage = vi.fn(async (page: number) => {
      await new Promise((resolve) => setTimeout(resolve, 2))
      if (page === 2) throw new Error('HTTP 429')
      return { items: [page], totalPages: 40 }
    })

    await expect(fetchAllPages(fetchPage)).rejects.toThrow('HTTP 429')
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(fetchPage.mock.calls.length).toBeLessThan(10)
  })

  it('stops requesting pages when the caller aborts', async () => {
    const controller = new AbortController()
    const fetchPage = vi.fn(async (page: number) => {
      if (page === 3) controller.abort()
      await new Promise((resolve) => setTimeout(resolve, 2))
      return { items: [page], totalPages: 40 }
    })

    await expect(fetchAllPages(fetchPage, controller.signal)).rejects.toThrow()
    expect(fetchPage.mock.calls.length).toBeLessThan(10)
  })
})

describe('totalPagesOf', () => {
  it('uses the size of the page actually received, which the server may clamp', () => {
    expect(totalPagesOf(250, 100)).toBe(3)
    expect(totalPagesOf(250, 50)).toBe(5)
    expect(totalPagesOf(0, 100)).toBe(1)
    expect(totalPagesOf(10, 0)).toBe(1)
  })
})
