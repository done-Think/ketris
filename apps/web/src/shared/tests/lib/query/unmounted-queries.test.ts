import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { trackUnmountedQueries, wasUnmountedSince } from '@shared/lib/query/unmounted-queries'

function setup() {
  let clock = 1_000
  const client = new QueryClient()
  trackUnmountedQueries(client.getQueryCache(), () => clock)
  const observe = (key: string) => {
    const observer = new QueryObserver(client, {
      queryKey: [key],
      queryFn: async () => key,
      enabled: false,
    })
    return observer.subscribe(() => {})
  }
  const query = (key: string) => client.getQueryCache().find({ queryKey: [key] })!
  return { client, observe, query, tick: (ms: number) => (clock += ms), now: () => clock }
}

describe('unmounted query tracker', () => {
  it('marks a query whose last observer left after the given time', async () => {
    const { client, observe, query, tick, now } = setup()
    const unsubscribe = observe('failed-area')
    tick(10)
    const failedAt = now()
    unsubscribe()
    await Promise.resolve()

    expect(wasUnmountedSince(client, query('failed-area'), failedAt)).toBe(true)
  })

  it('ignores queries that left earlier and queries that still have an observer', async () => {
    const { client, observe, query, tick, now } = setup()
    observe('other-page')()
    observe('shared')
    const shellObserver = observe('shared')
    tick(10)
    const failedAt = now()
    shellObserver()
    await Promise.resolve()

    expect(wasUnmountedSince(client, query('other-page'), failedAt)).toBe(false)
    expect(wasUnmountedSince(client, query('shared'), failedAt)).toBe(false)
  })

  it('forgets a query when a new observer subscribes to it again', async () => {
    const { client, observe, query, now } = setup()
    const failedAt = now()
    observe('failed-area')()
    observe('failed-area')
    await Promise.resolve()

    expect(wasUnmountedSince(client, query('failed-area'), failedAt)).toBe(false)
  })

  it('reports nothing for a client without the tracker', () => {
    const client = new QueryClient()
    const query = client.getQueryCache().build(client, { queryKey: ['untracked'] })

    expect(wasUnmountedSince(client, query, 0)).toBe(false)
  })
})
