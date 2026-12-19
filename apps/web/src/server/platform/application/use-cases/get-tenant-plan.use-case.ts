import { isAgencyManager } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'

import { PlatformPlanNotFoundError } from '../../domain/errors'
import { planCapacity } from '../../domain/plan-capacity'
import { calculateMonthlyCharge } from '../../domain/platform-plan'
import type { GetTenantPlanInput, TenantPlan } from '../../types/tenant-plan'
import { loadTenantPlanUsage } from '../load-tenant-plan-usage'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'

export class GetTenantPlanUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly plans: PlatformPlanRepository,
  ) {}

  async execute(input: GetTenantPlanInput): Promise<TenantPlan> {
    if (!isAgencyManager(input.actorRole))
      throw new ForbiddenError('Só o dono da conta vê o plano contratado.')
    const loaded = await loadTenantPlanUsage(this.tenants, this.plans, input.actorTenantId)
    if (!loaded) throw new PlatformPlanNotFoundError()
    const { tenant, plan, usage } = loaded

    return {
      accountType: tenant.accountType,
      status: tenant.status,
      billingExempt: tenant.billingExempt,
      monthlyPrice: plan.monthlyPrice,
      extraUnitPrice: plan.extraUnitPrice,
      capacity: planCapacity(plan, usage),
      monthlyCharge: calculateMonthlyCharge(plan, usage),
    }
  }
}
