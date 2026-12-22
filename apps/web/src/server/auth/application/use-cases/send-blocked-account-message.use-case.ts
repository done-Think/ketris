import type { Mailer } from '@server/shared/email/mailer.port'
import { describeFailure } from '@server/shared/observability/describe-failure'

import type { SendBlockedAccountMessageInput } from '../../types/blocked-contact'
import {
  AccountNotBlockedError,
  BlockedContactDeliveryFailedError,
  BlockedContactLimitReachedError,
  SupportContactNotConfiguredError,
} from '../../domain/errors'
import { buildBlockedAccountMessageEmail } from '../blocked-account-message-email'
import type { BlockedContactLimiter } from '../ports/blocked-contact-limiter.port'
import type { BlockedContactTokenService } from '../ports/blocked-contact-token.port'
import type { UserRepository } from '../ports/user-repository.port'

export class SendBlockedAccountMessageUseCase {
  constructor(
    private readonly tokens: BlockedContactTokenService,
    private readonly users: UserRepository,
    private readonly limiter: BlockedContactLimiter,
    private readonly mailer: Mailer,
    private readonly supportEmail: () => string | undefined,
  ) {}

  async execute(input: SendBlockedAccountMessageInput): Promise<void> {
    const { userId } = await this.tokens.verify(input.contactToken)
    const user = await this.users.findById(userId)
    if (!user || user.tenantStatus !== 'BLOCKED') throw new AccountNotBlockedError()
    const supportEmail = this.supportEmail()?.trim()
    if (!supportEmail) throw new SupportContactNotConfiguredError()

    const limit = await this.limiter.consume(user.id)
    if (!limit.allowed) throw new BlockedContactLimitReachedError(limit.retryAfter)

    const email = buildBlockedAccountMessageEmail({
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      tenantId: user.tenantId,
      tenantName: user.tenantName ?? user.tenantId,
      tenantSlug: user.tenantSlug ?? user.tenantId,
      subject: input.subject,
      message: input.message,
    })
    try {
      await this.mailer.send({ ...email, to: supportEmail, replyTo: user.email })
    } catch (error) {
      await this.limiter
        .release(user.id)
        .catch((releaseError: unknown) =>
          console.error('[blocked-contact] Limit release failed.', describeFailure(releaseError)),
        )
      throw new BlockedContactDeliveryFailedError(error)
    }
  }
}
