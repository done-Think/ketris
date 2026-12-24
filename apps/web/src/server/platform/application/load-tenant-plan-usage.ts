import { isSystemTenant } from '@shared/contracts/platform/system-tenants'

import type { TenantPlanUsage } from '../types/tenant-plan'
import type { PlatformPlanRepository } from './ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'

export async function loadTenantPlanUsage(
  tenants: PlatformTenantRepository,
  plans: PlatformPlanRepository,
  tenantId: string,
): Promise<TenantPlanUsage | null> {
  const tenant = await tenants.findById(tenantId)
  if (!tenant || isSystemTenant(tenant.slug)) return null
  const [allPlans, usage] = await Promise.all([plans.findAll(), tenants.countUsage([tenantId])])
  const plan = allPlans.find((candidate) => candidate.accountType === tenant.accountType)
  if (!plan) return null

  return { tenant, plan, usage: usage.get(tenantId) ?? { properties: 0, brokers: 0 } }
}
