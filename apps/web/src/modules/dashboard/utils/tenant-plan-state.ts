import type { TenantPlanState, TenantPlanStateParams } from '../types/tenant-plan'

export function tenantPlanState({
  billingExempt,
  subscription,
  access,
}: TenantPlanStateParams): TenantPlanState {
  if (billingExempt) return 'EXEMPT'
  if (access?.suspended) return 'OVERDUE'
  if (subscription.active) return 'ACTIVE'
  if (subscription.status === 'PENDING') return 'PENDING'
  if (!access?.trialEndsAt) return 'REQUIRED'
  return access.trialExpired ? 'EXPIRED' : 'TRIAL'
}

export function needsPlanPayment(state: TenantPlanState): boolean {
  return state !== 'EXEMPT' && state !== 'ACTIVE'
}
