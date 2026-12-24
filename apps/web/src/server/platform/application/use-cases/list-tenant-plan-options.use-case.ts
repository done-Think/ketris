import { TenantNotFoundError } from '../../domain/errors'
import { usageUnitFor } from '../../domain/platform-plan'
import type { TenantPlanOption, TenantSubscriptionActor } from '../../types/tenant-subscription'
import { assertSubscriptionManager } from '../assert-subscription-manager'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'

export class ListTenantPlanOptionsUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
  ) {}

  async execute(input: TenantSubscriptionActor): Promise<TenantPlanOption[]> {
    assertSubscriptionManager(input.actorRole)
    const [tenant, plans] = await Promise.all([
      this.tenants.findById(input.actorTenantId),
      this.plans.findAll(),
    ])
    if (!tenant) throw new TenantNotFoundError()

    return plans.map((plan) => ({
      accountType: plan.accountType,
      usageUnit: usageUnitFor(plan.accountType),
      monthlyPrice: plan.monthlyPrice,
      includedUnits: plan.includedUnits,
      extraUnitPrice: plan.extraUnitPrice,
      current: plan.accountType === tenant.accountType,
    }))
  }
}
