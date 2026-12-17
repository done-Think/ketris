import type { LateFeeSettings, UpdateLateFeeSettingsInput } from '../../types/late-fee-settings'
import { assertCanAccessFinance } from '../assert-can-access-finance'
import type { LateFeeSettingsRepository } from '../ports/late-fee-settings-repository.port'

export class UpdateLateFeeSettingsUseCase {
  constructor(private readonly repository: LateFeeSettingsRepository) {}

  async execute(input: UpdateLateFeeSettingsInput): Promise<LateFeeSettings> {
    assertCanAccessFinance(input.actorRole)

    return this.repository.save({
      tenantId: input.actorTenantId,
      updatedById: input.actorId,
      lateFeeRate: input.lateFeeRate,
      monthlyInterestRate: input.monthlyInterestRate,
    })
  }
}
