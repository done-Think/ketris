import { allowsAdditionalUnits, planCapacity } from '../domain/plan-capacity'
import { PlanLimitReachedError, TrialExpiredError } from '../domain/errors'
import { hasExpiredTrial } from '../domain/tenant-account'
import type { PlanCapacity } from '../types/plan-capacity'
import type { PlanUsageUnit } from '../types/platform-plan'
import { loadTenantPlanUsage } from './load-tenant-plan-usage'
import type { PlatformPlanRepository } from './ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'
import type { TenantTrialRepository } from './ports/tenant-trial-repository.port'

export class PlanCapacityGuard {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
    private readonly trials: TenantTrialRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async read(tenantId: string): Promise<PlanCapacity | null> {
    const loaded = await loadTenantPlanUsage(this.tenants, this.plans, tenantId)

    return loaded && !loaded.tenant.billingExempt ? planCapacity(loaded.plan, loaded.usage) : null
  }

  async assertAllows(
    tenantId: string,
    usageUnit: PlanUsageUnit,
    additionalUnits: number,
  ): Promise<void> {
    await this.assertTrialActive(tenantId)
    const capacity = await this.read(tenantId)
    if (
      capacity &&
      capacity.usageUnit === usageUnit &&
      !allowsAdditionalUnits(capacity, additionalUnits)
    )
      throw new PlanLimitReachedError(usageUnit)
  }

  async assertTrialActive(tenantId: string): Promise<void> {
    const trial = await this.trials.findTrial(tenantId)
    if (trial && hasExpiredTrial(trial, this.now())) throw new TrialExpiredError()
  }
}
