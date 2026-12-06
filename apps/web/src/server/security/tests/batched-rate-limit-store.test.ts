// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BatchedRateLimitStore } from '../batched-rate-limit-store'
import { InMemoryRateLimitStore, createRateLimitPolicy } from '../rate-limit'
import type {
  RateLimitInput,
  RateLimitReservationInput,
  SharedRateLimitStore,
} from '../types/rate-limit.types'

const policy = createRateLimitPolicy('api', 25, 60_000)

function setup({ batchSize = 10, maxEntries = 10_000, clockSkewMs = 0 } = {}) {
  const counter = new InMemoryRateLimitStore()
  const shared = {
    consume: vi.fn(async (input: RateLimitInput) => counter.consume(input)),
    reserve: vi.fn(async (input: RateLimitReservationInput) => {
      const results = Array.from({ length: input.tokens }, () => counter.consume(input))
      const last = results[results.length - 1]
      return {
        granted: results.filter((result) => result.allowed).length,
        remaining: last.remaining,
        resetAt: last.resetAt + clockSkewMs,
        observedAt: Date.now() + clockSkewMs,
      }
    }),
    cleanupExpired: vi.fn(async () => 0),
  } satisfies SharedRateLimitStore
  const store = new BatchedRateLimitStore(shared, {
    policyNames: new Set(['api']),
    batchSize,
    maxEntries,
  })
  const consume = (key = 'client') => store.consume({ key, policy })
  return { shared, store, consume }
}

describe('batched general API rate limit', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('reserves the general quota in batches and never allows more than the shared limit', async () => {
    const { shared, consume } = setup()
    const results = []
    for (let attempt = 0; attempt < 30; attempt += 1) results.push(await consume())

    expect(results.filter((result) => result.allowed)).toHaveLength(25)
    expect(results.slice(0, 3).map((result) => result.remaining)).toEqual([24, 23, 22])
    expect(results[25]).toMatchObject({ allowed: false, remaining: 0, retryAfter: 60 })
    expect(shared.reserve).toHaveBeenCalledTimes(3)
    expect(shared.consume).not.toHaveBeenCalled()
  })

  it.each([
    ['another policy', 10, createRateLimitPolicy('auth', 10, 900_000)],
    ['a batch size of 1', 1, policy],
  ])('writes once per request for %s', async (_, batchSize, otherPolicy) => {
    const { shared, store } = setup({ batchSize })
    await store.consume({ key: 'client', policy: otherPolicy })
    await store.consume({ key: 'client', policy: otherPolicy })

    expect(shared.consume).toHaveBeenCalledTimes(2)
    expect(shared.reserve).not.toHaveBeenCalled()
  })

  it('answers a blocked client locally and drops unused tokens when the window resets', async () => {
    const { shared, consume } = setup()
    for (let attempt = 0; attempt < 25; attempt += 1) await consume()
    vi.advanceTimersByTime(30_000)
    expect(await consume()).toMatchObject({ allowed: false, retryAfter: 30 })
    expect(shared.reserve).toHaveBeenCalledTimes(3)

    vi.advanceTimersByTime(30_000)
    expect(await consume()).toMatchObject({ allowed: true, remaining: 24 })
    vi.advanceTimersByTime(60_000)
    expect(await consume()).toMatchObject({ allowed: true, remaining: 24 })
    expect(shared.reserve).toHaveBeenCalledTimes(5)
  })

  it('shares one reservation between concurrent requests of the same client', async () => {
    const { shared, consume } = setup()
    const results = await Promise.all(Array.from({ length: 5 }, () => consume()))

    expect(results.every((result) => result.allowed)).toBe(true)
    expect(new Set(results.map((result) => result.remaining)).size).toBe(5)
    expect(shared.reserve).toHaveBeenCalledTimes(1)
  })

  it('fails closed when the reservation fails and retries on the next request', async () => {
    const { shared, consume } = setup()
    shared.reserve.mockRejectedValueOnce(new Error('database unavailable'))

    await expect(Promise.all([consume(), consume()])).rejects.toThrow('database unavailable')
    expect(await consume()).toMatchObject({ allowed: true })
  })

  it('measures the remaining window with the database clock', async () => {
    const { shared, consume } = setup({ clockSkewMs: 5_000 })
    expect(await consume()).toMatchObject({ retryAfter: 60 })
    vi.advanceTimersByTime(59_000)
    expect(await consume()).toMatchObject({ retryAfter: 1 })
    vi.advanceTimersByTime(1_000)
    await consume()
    expect(shared.reserve).toHaveBeenCalledTimes(2)
  })

  it('keeps one batch per client within the memory bound and delegates cleanup', async () => {
    const { shared, store, consume } = setup({ maxEntries: 2 })
    for (const key of ['first', 'second', 'third', 'first']) await consume(key)

    expect(shared.reserve.mock.calls.map(([input]) => input.key)).toEqual([
      'first',
      'second',
      'third',
      'first',
    ])
    await store.cleanupExpired()
    expect(shared.cleanupExpired).toHaveBeenCalledTimes(1)
  })
})
