import type { LateFeeSettings, LateFeeSettingsRow } from '../types/late-fee-settings'

export function toLateFeeSettings(row: LateFeeSettingsRow): LateFeeSettings {
  return {
    lateFeeRate: row.lateFeeRate.toNumber(),
    monthlyInterestRate: row.monthlyInterestRate.toNumber(),
    updatedAt: row.updatedAt,
  }
}
