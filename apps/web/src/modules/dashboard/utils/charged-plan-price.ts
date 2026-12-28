import type { ApiTenantSubscription } from '../types/tenant-plan'

export function chargedPlanPrice(subscription: ApiTenantSubscription): number {
  return subscription.monthlyPrice
}
