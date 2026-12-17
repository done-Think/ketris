import type { LateFeeRates, LateFeeSettingsReader } from '../types/late-fee-settings'

export async function findConfiguredLateFeeRates(
  tx: LateFeeSettingsReader,
  tenantId: string,
): Promise<LateFeeRates | null> {
  const row = await tx.agencyLateFeeSettings.findUnique({
    where: { tenantId },
    select: { lateFeeRate: true, monthlyInterestRate: true },
  })
  return row
    ? {
        lateFeeRate: row.lateFeeRate.toNumber(),
        monthlyInterestRate: row.monthlyInterestRate.toNumber(),
      }
    : null
}
