import { createHmac } from 'node:crypto'

import type { ReviewReporterKeys } from '../application/ports/review-report-guard.port'

export class HashedReviewReporterKeys implements ReviewReporterKeys {
  constructor(
    private readonly secret: () => string | undefined = () => process.env.AUTH_TOKEN_SECRET,
  ) {}

  keyOf(clientAddress: string): string {
    const secret = this.secret()
    if (!secret) throw new Error('Review report key secret is unavailable.')

    return createHmac('sha256', secret)
      .update('ketris:review-report:v1\0')
      .update(clientAddress)
      .digest('hex')
  }
}
