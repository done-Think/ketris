import { allowsAdditionalUnits, planCapacity } from '../domain/plan-capacity'
import { PlanLimitReachedError } from '../domain/errors'
import { isBillableTenant } from '../domain/platform-plan'
import type { PlanCapacity } from '../types/plan-capacity'
import type { PlanUsageUnit } from '../types/platform-plan'
import type { PlatformPlanRepository } from './ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'

export class PlanCapacityGuard {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
  ) {}

  async read(tenantId: string): Promise<PlanCapacity | null> {
    const tenant = await this.tenants.findById(tenantId)
    if (!tenant || !isBillableTenant(tenant.slug)) return null
    const [plans, usage] = await Promise.all([
      this.plans.findAll(),
      this.tenants.countUsage([tenantId]),
    ])
    const plan = plans.find((candidate) => candidate.accountType === tenant.accountType)
    if (!plan) return null

    return planCapacity(plan, usage.get(tenantId) ?? { properties: 0, brokers: 0 })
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
