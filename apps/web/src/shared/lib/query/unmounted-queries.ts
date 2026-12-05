import type { Query, QueryCache, QueryClient } from '@tanstack/react-query'

type TrackedQuery = Pick<Query, 'queryHash' | 'getObserversCount'>

// When a route segment fails, React unmounts it and its queries lose their last observer. This
// tracker keeps the time of that event per query, so the error fallback can reset only the queries
// of the area that failed, instead of every inactive query in the cache.
const lastObserverRemovedAt = new WeakMap<QueryCache, Map<string, number>>()

export function trackUnmountedQueries(cache: QueryCache, now: () => number = Date.now) {
  const removedAt = new Map<string, number>()
  lastObserverRemovedAt.set(cache, removedAt)

  return cache.subscribe((event) => {
    const { queryHash } = event.query
    if (event.type === 'observerRemoved' && event.query.getObserversCount() === 0)
      removedAt.set(queryHash, now())
    else if (event.type === 'observerAdded' || event.type === 'removed') removedAt.delete(queryHash)
  })
}

// True for a query that has no observer now and lost its last one at or after `since`.
export function wasUnmountedSince(client: QueryClient, query: TrackedQuery, since: number) {
  const removedAt = lastObserverRemovedAt.get(client.getQueryCache())?.get(query.queryHash)
  return removedAt !== undefined && removedAt >= since && query.getObserversCount() === 0
}
