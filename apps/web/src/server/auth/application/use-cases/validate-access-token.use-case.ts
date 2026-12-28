import { UnauthorizedError } from '@server/shared/errors'
import { hasPaidAccess, platformToday } from '@server/platform/public/paid-access'
import { isTrialExpired } from '@server/platform/public/trial-access'

import { assertUserCanAuthenticate } from '../../domain/user-access-policy'
import type { AccessTokenPayload, TokenService } from '../ports/token-service.port'
import type { UserRepository } from '../ports/user-repository.port'
import type { User } from '../../domain/user.entity'

function hasExpiredTenantTrial(user: User, now: Date): boolean {
  if (!user.tenantStatus) return false
  return isTrialExpired(
    {
      status: user.tenantStatus,
      trialEndsAt: user.tenantTrialEndsAt ?? null,
      accessUntil: user.tenantAccessUntil ?? null,
      billingExempt: user.tenantBillingExempt ?? false,
    },
    now,
  )
}

function hasTenantPaidAccess(user: User, now: Date): boolean {
  if (!user.tenantStatus) return true
  return hasPaidAccess(
    {
      status: user.tenantStatus,
      accessUntil: user.tenantAccessUntil ?? null,
      billingExempt: user.tenantBillingExempt ?? false,
    },
    platformToday(now),
  )
}

export class ValidateAccessTokenUseCase {
  constructor(
    private readonly tokens: TokenService,
    private readonly users: UserRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(token: string): Promise<AccessTokenPayload> {
    const payload = await this.tokens.verify(token)
    const user = await this.users.findById(payload.sub)
    if (
      !user ||
      user.tenantId !== payload.tenantId ||
      user.role !== payload.role ||
      (user.sessionVersion ?? 0) !== (payload.sessionVersion ?? 0)
    ) {
      throw new UnauthorizedError()
    }
    assertUserCanAuthenticate(user)
    return {
      ...payload,
      tenantTrialExpired: hasExpiredTenantTrial(user, this.now()),
      tenantSuspended: !hasTenantPaidAccess(user, this.now()),
    }
  }
}
