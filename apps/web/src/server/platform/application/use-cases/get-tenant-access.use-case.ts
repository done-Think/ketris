import { hasExpiredTrial } from '../../domain/tenant-account'
import type { GetTenantAccessInput, TenantAccess } from '../../types/tenant-trial'
import type { TenantTrialRepository } from '../ports/tenant-trial-repository.port'

export class GetTenantAccessUseCase {
  constructor(
    private readonly trials: TenantTrialRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: GetTenantAccessInput): Promise<TenantAccess> {
    const trial = await this.trials.findTrial(input.actorTenantId)
    if (!trial) return { trialEndsAt: null, trialExpired: false, suspended: false }

    return {
      trialEndsAt: trial.trialEndsAt,
      trialExpired: hasExpiredTrial(trial, this.now()),
      suspended: trial.status === 'SUSPENDED',
    }
  }
}
