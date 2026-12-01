export interface FetchedPage<T> {
  items: readonly T[]
  totalPages: number
}

/** Enough to overlap latency without pushing a user past the API rate limit (300 req/min). */
export const MAX_PARALLEL_PAGE_REQUESTS = 4

/**
 * Single pagination helper for the client: page 1 tells how many pages exist, then pages 2..N
 * are fetched in parallel (bounded) and concatenated in page order. Any failed page fails the
 * whole call, so a selector never shows a silently truncated list.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<FetchedPage<T>>,
): Promise<T[]> {
  const first = await fetchPage(1)
  const remaining = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => i + 2)
  const pages: (readonly T[])[] = [first.items]

  let next = 0
  async function worker(): Promise<void> {
    while (next < remaining.length) {
      const index = next
      next += 1
      const page = remaining[index]
      pages[page - 1] = (await fetchPage(page)).items
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(MAX_PARALLEL_PAGE_REQUESTS, remaining.length) }, worker),
  )
  return pages.flat()
}

/**
 * For endpoints that return a total item count instead of a page count. Pass the size of the page
 * actually received: the server may clamp the requested page size.
 */
export function totalPagesOf(totalItems: number, pageSize: number): number {
  return pageSize > 0 ? Math.max(1, Math.ceil(totalItems / pageSize)) : 1
}
