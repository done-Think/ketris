import type {
  BatchedRateLimitOptions,
  RateLimitInput,
  RateLimitPolicy,
  RateLimitResult,
  RateLimitStore,
  ReservedRateLimitBatch,
  SharedRateLimitStore,
} from './types/rate-limit.types'

export class BatchedRateLimitStore implements RateLimitStore {
  private readonly batches = new Map<string, ReservedRateLimitBatch>()
  private readonly reservations = new Map<string, Promise<void>>()
  private readonly maxEntries: number

  constructor(
    private readonly shared: SharedRateLimitStore,
    private readonly options: BatchedRateLimitOptions,
  ) {
    this.maxEntries = options.maxEntries ?? 10_000
  }

  async consume(input: RateLimitInput): Promise<RateLimitResult> {
    if (this.options.batchSize <= 1 || !this.options.policyNames.has(input.policy.name)) {
      return this.shared.consume(input)
    }

    const entryKey = `${input.policy.name}:${input.key}`
    for (;;) {
      const local = this.take(entryKey, input.policy)
      if (local) return local

      const pending = this.reservations.get(entryKey)
      if (pending) {
        await pending.catch(() => undefined)
        continue
      }

      const reservation = this.reserve(entryKey, input)
      this.reservations.set(entryKey, reservation)
      try {
        await reservation
      } finally {
        this.reservations.delete(entryKey)
      }
    }
  }

  cleanupExpired(): Promise<number> {
    return this.shared.cleanupExpired()
  }

  private take(entryKey: string, policy: RateLimitPolicy): RateLimitResult | null {
    const batch = this.batches.get(entryKey)
    if (!batch) return null

    const now = Date.now() + batch.clockOffset
    if (batch.resetAt <= now) {
      this.batches.delete(entryKey)
      return null
    }

    const retryAfter = Math.max(Math.ceil((batch.resetAt - now) / 1000), 1)
    if (batch.tokens > 0) {
      batch.tokens -= 1
      return {
        allowed: true,
        limit: policy.limit,
        remaining: batch.remaining + batch.tokens,
        resetAt: batch.resetAt,
        retryAfter,
      }
    }

    if (batch.remaining > 0) {
      this.batches.delete(entryKey)
      return null
    }

    return { allowed: false, limit: policy.limit, remaining: 0, resetAt: batch.resetAt, retryAfter }
  }

  private async reserve(entryKey: string, input: RateLimitInput): Promise<void> {
    const reservation = await this.shared.reserve({
      key: input.key,
      policy: input.policy,
      tokens: this.options.batchSize,
    })
    this.prune(Date.now())
    this.batches.set(entryKey, {
      tokens: reservation.granted,
      remaining: reservation.remaining,
      resetAt: reservation.resetAt,
      clockOffset: reservation.observedAt - Date.now(),
    })
  }

  private prune(now: number) {
    if (this.batches.size < this.maxEntries) return

    for (const [key, batch] of this.batches) {
      if (batch.resetAt <= now + batch.clockOffset) this.batches.delete(key)
    }
    for (const key of this.batches.keys()) {
      if (this.batches.size < this.maxEntries) break
      this.batches.delete(key)
    }
  }
}
