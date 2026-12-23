import { PlatformPlanNotFoundError, TenantNotFoundError } from '../domain/errors'
import { planForAccountType } from '../domain/platform-plan'
import type { PlatformPlanRepository } from './ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'

export async function loadTenantAccess(
  tenants: PlatformTenantRepository,
  plans: PlatformPlanRepository,
  tenantId: string,
) {
  const [tenant, allPlans] = await Promise.all([tenants.findById(tenantId), plans.findAll()])
  if (!tenant) throw new TenantNotFoundError()
  const plan = planForAccountType(allPlans, tenant.accountType)
  if (!plan) throw new PlatformPlanNotFoundError()
  return { tenant, plan }
}
