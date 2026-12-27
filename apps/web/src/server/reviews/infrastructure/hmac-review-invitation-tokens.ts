import { createHash, createHmac } from 'node:crypto'

import { AppError } from '@server/shared/errors'

import type { ReviewInvitationTokens } from '../application/ports/review-invitation-tokens.port'
import type { ReviewInvitationToken } from '../types/review-invitation'

export class HmacReviewInvitationTokens implements ReviewInvitationTokens {
  constructor(
    private readonly secret: () => string | undefined = () => process.env.AUTH_TOKEN_SECRET,
  ) {}

  issue(invitationId: string): ReviewInvitationToken {
    const secret = this.secret()
    if (!secret)
      throw new AppError('Convite de avaliação indisponível.', {
        status: 503,
        code: 'REVIEW_INVITATION_UNAVAILABLE',
      })
    const token = createHmac('sha256', secret)
      .update(`review-invitation:${invitationId}`)
      .digest('base64url')

    return { token, tokenHash: this.hash(token) }
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }
}
