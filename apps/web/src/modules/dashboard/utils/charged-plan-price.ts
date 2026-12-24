import type { ApiTenantPlan, ApiTenantSubscription } from '../types/tenant-plan'

export function chargedPlanPrice(
  plan: ApiTenantPlan,
  subscription: ApiTenantSubscription,
): number | undefined {
  if (subscription.monthlyPrice !== null) return subscription.monthlyPrice
  return subscription.active ? undefined : plan.monthlyPrice
}
