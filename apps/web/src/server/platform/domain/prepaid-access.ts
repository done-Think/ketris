import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { TenantStatus } from '../types/tenant-account'
import { PLATFORM_TIME_ZONE } from './platform-calendar'

export interface PaidAccessPeriod {
  accessUntil: Date
  accessAnchorDay: number
}

export interface AccessExtensionInput {
  today: Date
  accessUntil: Date | null
  accessAnchorDay: number | null
  trialEndsAt: Date | null
  status: TenantStatus
}

export function platformToday(now: Date): Date {
  return calendarDateInTimeZone(now, PLATFORM_TIME_ZONE)
}

export function addMonthOnAnchor(from: Date, anchorDay: number): Date {
  const year = from.getUTCFullYear()
  const month = from.getUTCMonth() + 1
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(anchorDay, lastDay)))
}

interface AccessBase {
  date: Date
  fromTrial: boolean
}

function currentAccessBase(input: AccessExtensionInput): AccessBase | null {
  const trialDay =
    input.status === 'TRIAL' && input.trialEndsAt ? platformToday(input.trialEndsAt) : null
  const openTrialDay = trialDay && trialDay >= input.today ? trialDay : null
  if (openTrialDay && (!input.accessUntil || openTrialDay > input.accessUntil))
    return { date: openTrialDay, fromTrial: true }
  return input.accessUntil ? { date: input.accessUntil, fromTrial: false } : null
}

export function extendPaidAccess(input: AccessExtensionInput): PaidAccessPeriod {
  const current = currentAccessBase(input)
  if (!current || current.date < input.today) {
    const anchorDay = input.today.getUTCDate()
    return { accessUntil: addMonthOnAnchor(input.today, anchorDay), accessAnchorDay: anchorDay }
  }
  const anchorDay = current.fromTrial
    ? current.date.getUTCDate()
    : (input.accessAnchorDay ?? current.date.getUTCDate())
  return { accessUntil: addMonthOnAnchor(current.date, anchorDay), accessAnchorDay: anchorDay }
}

export function hasPaidAccess(
  tenant: { status: TenantStatus; accessUntil: Date | null; billingExempt: boolean },
  today: Date,
): boolean {
  if (tenant.billingExempt) return true
  if (tenant.status === 'TRIAL') return true
  if (tenant.status !== 'ACTIVE') return false
  return tenant.accessUntil !== null && tenant.accessUntil >= today
}
