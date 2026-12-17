import { emptyLateFeeSettings } from '../../domain/late-fee-settings'
import type { LateFeeSettings, LateFeeSettingsActor } from '../../types/late-fee-settings'
import { assertCanReadLateFeeSettings } from '../assert-can-read-late-fee-settings'
import type { LateFeeSettingsRepository } from '../ports/late-fee-settings-repository.port'

export class GetLateFeeSettingsUseCase {
  constructor(private readonly repository: LateFeeSettingsRepository) {}

  async execute(input: LateFeeSettingsActor): Promise<LateFeeSettings> {
    assertCanReadLateFeeSettings(input.actorRole)

    return (await this.repository.find(input.actorTenantId)) ?? emptyLateFeeSettings
  }
}
