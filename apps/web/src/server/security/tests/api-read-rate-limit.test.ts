import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiReadRateLimiter } from '../api-read-rate-limit'
import { createRateLimitPolicy } from '../rate-limit'

const input = { key: 'client', policy: createRateLimitPolicy('api', 300, 60_000) }
const result = { allowed: true, limit: 300, remaining: 299, resetAt: 60_000, retryAfter: 60 }

afterEach(() => vi.useRealTimers())

describe('bounded API read fallback', () => {
  it('queues 100 healthy reads without using fallback while the counter is busy', async () => {
    vi.useFakeTimers()
    const store = {
      consume: vi.fn(
        () => new Promise<typeof result>((resolve) => setTimeout(() => resolve(result), 10)),
      ),
    }
    const limiter = new ApiReadRateLimiter(store)
    const responses = Promise.all(Array.from({ length: 100 }, () => limiter.consume(input)))
    await vi.advanceTimersByTimeAsync(1_500)
    expect(await responses).toEqual(Array.from({ length: 100 }, () => result))
    expect(store.consume).toHaveBeenCalledTimes(100)
  })

  it('rejects queue overflow without opening the circuit or consuming fallback quota', async () => {
    const gate = Promise.withResolvers<typeof result>()
    const store = { consume: vi.fn().mockReturnValueOnce(gate.promise).mockResolvedValue(result) }
    const limiter = new ApiReadRateLimiter(store)
    const requests = Array.from({ length: 128 }, () => limiter.consume(input))
    await expect(limiter.consume(input)).rejects.toThrow('queue capacity')
    gate.resolve(result)
    expect(await Promise.all(requests)).toEqual(Array.from({ length: 128 }, () => result))
    expect(await limiter.consume(input)).toEqual(result)
  })

  it('preserves the shared counter result when healthy', async () => {
    const store = { consume: vi.fn().mockResolvedValue({ ...result, allowed: false }) }
    expect(await new ApiReadRateLimiter(store).consume(input)).toEqual({
      ...result,
      allowed: false,
    })
  })

  it('expires waiting reads without sending their operations or opening the circuit', async () => {
    vi.useFakeTimers()
    const store = {
      consume: vi.fn(
        () => new Promise<typeof result>((resolve) => setTimeout(() => resolve(result), 900)),
      ),
    }
    const limiter = new ApiReadRateLimiter(store)
    const requests = Promise.allSettled(Array.from({ length: 20 }, () => limiter.consume(input)))
    await vi.advanceTimersByTimeAsync(11_000)
    const responses = await requests
    expect(responses.filter(({ status }) => status === 'fulfilled')).toHaveLength(12)
    expect(responses.filter(({ status }) => status === 'rejected')).toHaveLength(8)
    expect(store.consume).toHaveBeenCalledTimes(12)
    const recovered = limiter.consume(input)
    await vi.advanceTimersByTimeAsync(900)
    expect(await recovered).toEqual(result)
  })

  it('bounds the total fallback budget across different clients and recovers after cooldown', async () => {
    vi.useFakeTimers()
    const store = { consume: vi.fn().mockRejectedValue(new Error('database unavailable')) }
    const limiter = new ApiReadRateLimiter(store)
    const responses = []
    for (let i = 0; i < 100; i++)
      responses.push(await limiter.consume({ ...input, key: `ip-${i}` }))
    expect(responses.filter((response) => response.allowed)).toHaveLength(30)
    expect(store.consume).toHaveBeenCalledOnce()
    store.consume.mockResolvedValue(result)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await limiter.consume(input)).toEqual(result)
  })

  it('does not accumulate abandoned queries when PostgreSQL stalls', async () => {
    vi.useFakeTimers()
    const gate = Promise.withResolvers<typeof result>()
    const store = { consume: vi.fn().mockReturnValue(gate.promise) }
    const limiter = new ApiReadRateLimiter(store)
    const responses = Promise.all(Array.from({ length: 100 }, () => limiter.consume(input)))
    await vi.advanceTimersByTimeAsync(1_000)
    expect((await responses).filter((response) => response.allowed)).toHaveLength(30)
    expect(store.consume).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(6_000)
    expect((await limiter.consume(input)).degraded).toBe(true)
    expect(store.consume).toHaveBeenCalledTimes(1)
    gate.resolve(result)
    await vi.advanceTimersByTimeAsync(0)
    expect(await limiter.consume(input)).toEqual(result)
  })
})
