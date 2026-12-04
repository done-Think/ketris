import { createRateLimitPolicy, InMemoryRateLimitStore } from './rate-limit'
import type { RateLimitInput, RateLimitResult, RateLimitStore } from './types/rate-limit.types'

const fallbackPolicy = createRateLimitPolicy('api-read-fallback', 30, 10_000)

export class ApiReadRateLimiter {
  private readonly fallback = new InMemoryRateLimitStore()
  private pending = 0
  private unavailableUntil = 0
  private queue = Promise.resolve()
  private sharedPending = false

  constructor(private readonly store: RateLimitStore) {}

  async consume(input: RateLimitInput): Promise<RateLimitResult & { degraded?: boolean }> {
    if (Date.now() < this.unavailableUntil || (this.sharedPending && this.pending === 0))
      return this.consumeFallback()
    if (this.pending >= 128) throw new Error('Read rate limit queue capacity exceeded.')

    this.pending += 1
    const previous = this.queue
    const gate = Promise.withResolvers<void>()
    this.queue = gate.promise
    let expired = false
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        previous,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            expired = true
            reject(new Error('Read rate limit queue deadline exceeded.'))
          }, 10_000)
        }),
      ])
      clearTimeout(timer)
      if (Date.now() < this.unavailableUntil || this.sharedPending) return this.consumeFallback()
      return await this.consumeShared(input)
    } finally {
      clearTimeout(timer)
      const release = () => {
        this.pending -= 1
        gate.resolve()
      }
      if (expired) void previous.then(release)
      else release()
    }
  }

  private async consumeShared(
    input: RateLimitInput,
  ): Promise<RateLimitResult & { degraded?: boolean }> {
    this.sharedPending = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const operation = Promise.resolve()
      .then(() => this.store.consume(input))
      .finally(() => {
        this.sharedPending = false
      })

    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Rate limit deadline exceeded.')), 1_000)
        }),
      ])
    } catch {
      this.unavailableUntil = Date.now() + 5_000
      return this.consumeFallback()
    } finally {
      clearTimeout(timer)
    }
  }

  private consumeFallback() {
    return {
      ...this.fallback.consume({ policy: fallbackPolicy, key: 'instance' }),
      degraded: true,
    }
  }
}
