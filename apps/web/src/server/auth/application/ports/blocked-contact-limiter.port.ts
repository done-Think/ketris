export interface BlockedContactLimit {
  allowed: boolean
  retryAfter: number
}

export interface BlockedContactLimiter {
  consume(userId: string): Promise<BlockedContactLimit>
  release(userId: string): Promise<void>
}
