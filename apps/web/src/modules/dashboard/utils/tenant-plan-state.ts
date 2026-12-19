import type { ApiTenantAccess } from '../types/tenant-access'
import type { ApiTenantSubscription, TenantPlanState } from '../types/tenant-plan'

export function tenantPlanState(
  subscription: ApiTenantSubscription,
  access?: ApiTenantAccess,
): TenantPlanState {
  if (subscription.active) return 'ACTIVE'
  if (subscription.status === 'PENDING') return 'PENDING'
  if (!access?.trialEndsAt) return 'REQUIRED'
  return access.trialExpired ? 'EXPIRED' : 'TRIAL'
}
