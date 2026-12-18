import type { ApiTenantSubscription, TenantPlanSummaryStatus } from '../types/tenant-plan'

export function tenantPlanSummaryStatus(
  subscription: ApiTenantSubscription,
): TenantPlanSummaryStatus {
  if (subscription.active) return 'ACTIVE'
  return subscription.status === 'PENDING' ? 'PENDING' : 'OFFLINE'
}
