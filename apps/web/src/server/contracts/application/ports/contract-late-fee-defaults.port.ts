import type { LateFeeRateValues } from '@shared/contracts/financial/late-fee-rates.types'

export interface ContractLateFeeDefaults {
  find(tenantId: string): Promise<LateFeeRateValues | null>
}
