export interface ReviewAttemptLimiter {
  consume(authorUserId: string): Promise<boolean>
}
