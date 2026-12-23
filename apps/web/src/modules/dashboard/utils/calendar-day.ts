import type { useFormatter } from 'next-intl'

import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { ApiTenantAccess } from '../types/tenant-access'
import type { ApiTenantSubscription } from '../types/tenant-plan'

const DAY_MS = 24 * 60 * 60 * 1000

type CalendarDayFormatter = Pick<ReturnType<typeof useFormatter>, 'dateTime'>

function calendarDayToDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`)
}

export function formatCalendarDay(format: CalendarDayFormatter, day: string): string {
  return format.dateTime(calendarDayToDate(day), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function daysUntilCalendarDay(day: string, now: Date): number {
  const today = calendarDateInTimeZone(now)
  return Math.round((calendarDayToDate(day).getTime() - today.getTime()) / DAY_MS)
}

export function trialEndDay(access: ApiTenantAccess | undefined): string | null {
  if (!access?.trialEndsAt) return null
  return calendarDateInTimeZone(new Date(access.trialEndsAt)).toISOString().slice(0, 10)
}

export function planReferenceDay(
  subscription: ApiTenantSubscription,
  access: ApiTenantAccess | undefined,
): string | null {
  return subscription.accessUntil ?? trialEndDay(access)
}

export function isTrialLastDay(
  access: ApiTenantAccess | undefined,
  subscription: ApiTenantSubscription | undefined,
  now: Date,
): boolean {
  if (!access || !subscription) return false
  if (subscription.billingExempt || subscription.accessUntil) return false
  if (access.suspended || access.trialExpired) return false
  return trialEndDay(access) === calendarDateInTimeZone(now).toISOString().slice(0, 10)
}
