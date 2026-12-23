import type {
  ApiTenantSubscription,
  TenantPlanState,
  TenantPlanStateParams,
} from '../types/tenant-plan'

export function isAccessPaid(subscription: ApiTenantSubscription): boolean {
  return subscription.hasAccess && subscription.accessUntil !== null
}

export function tenantPlanState({
  billingExempt,
  subscription,
  access,
}: TenantPlanStateParams): TenantPlanState {
  if (billingExempt) return 'EXEMPT'
  if (access?.suspended) return 'OVERDUE'
  if (isAccessPaid(subscription)) return 'ACTIVE'
  if (subscription.pendingPaymentId !== null) return 'PENDING'
  if (!access?.trialEndsAt) return 'REQUIRED'
  return access.trialExpired ? 'EXPIRED' : 'TRIAL'
}

export function needsPlanPayment(state: TenantPlanState): boolean {
  return state !== 'EXEMPT' && state !== 'ACTIVE'
}
