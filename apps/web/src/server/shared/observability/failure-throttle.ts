const THROTTLE_WINDOW_MS = 60_000
const MAX_TRACKED_FAILURES = 500

export class FailureThrottle {
  private readonly lastReportedAt = new Map<string, number>()

  allows(key: string): boolean {
    const now = Date.now()
    const last = this.lastReportedAt.get(key)
    if (last !== undefined && now - last < THROTTLE_WINDOW_MS) return false
    if (this.lastReportedAt.size >= MAX_TRACKED_FAILURES) this.lastReportedAt.clear()
    this.lastReportedAt.set(key, now)
    return true
  }
}
