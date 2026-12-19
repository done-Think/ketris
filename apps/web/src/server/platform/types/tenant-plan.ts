import type { UserRole } from '@server/auth/domain/user.entity'

import type { PlanCapacity } from './plan-capacity'
import type { MonthlyCharge, PlatformPlan, TenantUsage } from './platform-plan'
import type { PlatformTenant } from './platform-tenant'
import type { TenantAccountType, TenantStatus } from './tenant-account'

export interface GetTenantPlanInput {
  actorTenantId: string
  actorRole: UserRole
}

export interface TenantPlan {
  accountType: TenantAccountType
  status: TenantStatus
  billingExempt: boolean
  monthlyPrice: number
  extraUnitPrice: number
  capacity: PlanCapacity
  monthlyCharge: MonthlyCharge
}

export interface TenantPlanUsage {
  tenant: PlatformTenant
  plan: PlatformPlan
  usage: TenantUsage
}
