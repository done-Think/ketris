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

function currentAccessBase(input: AccessExtensionInput): Date | null {
  if (input.status === 'TRIAL' && input.trialEndsAt) {
    const trialDay = platformToday(input.trialEndsAt)
    if (trialDay >= input.today) return trialDay
  }
  return input.accessUntil
}

export function extendPaidAccess(input: AccessExtensionInput): PaidAccessPeriod {
  const current = currentAccessBase(input)
  const isCurrent = current !== null && current >= input.today
  const base = isCurrent ? current : input.today
  const anchorDay = isCurrent
    ? (input.accessAnchorDay ?? base.getUTCDate())
    : input.today.getUTCDate()
  const isTrialBase = isCurrent && current !== input.accessUntil
  const effectiveAnchor = isTrialBase ? base.getUTCDate() : anchorDay
  return {
    accessUntil: addMonthOnAnchor(base, effectiveAnchor),
    accessAnchorDay: effectiveAnchor,
  }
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
