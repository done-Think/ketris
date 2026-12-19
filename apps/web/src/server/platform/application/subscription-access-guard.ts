import { SubscriptionRequiredError } from '../domain/errors'
import { canPublishWithAccount } from '../domain/tenant-account'
import type { TenantTrialRepository } from './ports/tenant-trial-repository.port'

export class SubscriptionAccessGuard {
  constructor(
    private readonly trials: TenantTrialRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async assertCanPublish(tenantId: string): Promise<void> {
    const account = await this.trials.findTrial(tenantId)
    if (!account || !canPublishWithAccount(account, this.now()))
      throw new SubscriptionRequiredError()
  }
}
