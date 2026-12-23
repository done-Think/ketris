import type { ApiTenantSubscription } from '../types/tenant-plan'
import { isAccessPaid } from './tenant-plan-state'

export function chargedPlanPrice(subscription: ApiTenantSubscription): number | undefined {
  return isAccessPaid(subscription) ? undefined : subscription.monthlyPrice
}
