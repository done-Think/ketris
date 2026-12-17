import type { LateFeeSettings, LateFeeSettingsWrite } from '../../types/late-fee-settings'

export interface LateFeeSettingsRepository {
  find(tenantId: string): Promise<LateFeeSettings | null>
  save(settings: LateFeeSettingsWrite): Promise<LateFeeSettings>
}
