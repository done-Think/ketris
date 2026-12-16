import { allowsAdditionalUnits, planCapacity } from '../domain/plan-capacity'
import { PlanLimitReachedError } from '../domain/errors'
import type { PlanCapacity } from '../types/plan-capacity'
import type { PlanUsageUnit } from '../types/platform-plan'
import { loadTenantPlanUsage } from './load-tenant-plan-usage'
import type { PlatformPlanRepository } from './ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'

export class PlanCapacityGuard {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
  ) {}

  async read(tenantId: string): Promise<PlanCapacity | null> {
    const loaded = await loadTenantPlanUsage(this.tenants, this.plans, tenantId)

    return loaded ? planCapacity(loaded.plan, loaded.usage) : null
  }

  async assertAllows(
    tenantId: string,
    usageUnit: PlanUsageUnit,
    additionalUnits: number,
  ): Promise<void> {
    const capacity = await this.read(tenantId)
    if (
      capacity &&
      capacity.usageUnit === usageUnit &&
      !allowsAdditionalUnits(capacity, additionalUnits)
    )
      throw new PlanLimitReachedError(usageUnit)
  }
}
