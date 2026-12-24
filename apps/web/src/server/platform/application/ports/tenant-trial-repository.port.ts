import type { TenantTrial } from '../../types/tenant-trial'

export interface TenantTrialRepository {
  findTrial(tenantId: string): Promise<TenantTrial | null>
}
