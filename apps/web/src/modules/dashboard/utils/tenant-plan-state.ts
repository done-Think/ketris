import { EXPIRING_ACCESS_DAYS } from '../config/tenant-plan-state'
import type {
  OverdueReason,
  OverdueReasonParams,
  TenantPlanState,
  TenantPlanStateParams,
} from '../types/tenant-plan'
import { daysUntilCalendarDay } from './calendar-day'

export function tenantPlanState({
  billingExempt,
  subscription,
  access,
  now = new Date(),
}: TenantPlanStateParams): TenantPlanState {
  if (billingExempt) return 'EXEMPT'
  if (access?.suspended || !subscription.hasAccess) return 'OVERDUE'
  if (subscription.accessUntil) {
    const days = daysUntilCalendarDay(subscription.accessUntil, now)
    if (days < 0) return 'OVERDUE'
    return days <= EXPIRING_ACCESS_DAYS ? 'EXPIRING' : 'ACTIVE'
  }
  return access?.trialExpired ? 'OVERDUE' : 'TRIAL'
}

export function needsPlanPayment(state: TenantPlanState): boolean {
  return state !== 'EXEMPT'
}

export function overdueReason({
  accessUntil,
  access,
  now = new Date(),
}: OverdueReasonParams): OverdueReason {
  if (accessUntil) return daysUntilCalendarDay(accessUntil, now) < 0 ? 'EXPIRED' : 'MANUAL'
  return access?.trialExpired && access.trialEndsAt ? 'TRIAL_ENDED' : 'MANUAL'
}
