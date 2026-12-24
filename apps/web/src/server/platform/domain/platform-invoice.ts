import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type {
  FinanceTrialTenant,
  PlatformInvoice,
  PlatformInvoiceResponse,
  TrialTenant,
  TrialTenantResponse,
} from '../types/platform-invoice'
import { PLATFORM_TIME_ZONE } from './platform-calendar'
import { toPlatformTenantResponse } from './platform-tenant.entity'

export const PLATFORM_INVOICE_STATUSES = ['OPEN', 'PAID'] as const

export const OVERDUE_TOLERANCE_DAYS = 3

export const TRIAL_ENDING_SOON_DAYS = 3

export const EXPIRED_TRIAL_WINDOW_DAYS = 30

function platformToday(now: Date): Date {
  return calendarDateInTimeZone(now, PLATFORM_TIME_ZONE)
}

function shiftDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days))
}

export function overdueCutoff(now: Date): Date {
  return platformToday(now)
}

export function suspensionCutoff(now: Date): Date {
  return shiftDays(platformToday(now), -OVERDUE_TOLERANCE_DAYS)
}

export function trialsEndingSoonLimit(now: Date): Date {
  return new Date(now.getTime() + TRIAL_ENDING_SOON_DAYS * 24 * 60 * 60 * 1000)
}

export function expiredTrialsSince(now: Date): Date {
  return new Date(now.getTime() - EXPIRED_TRIAL_WINDOW_DAYS * 24 * 60 * 60 * 1000)
}

export function isTrialExpired(trial: Pick<TrialTenant, 'trialEndsAt'>, now: Date): boolean {
  return trial.trialEndsAt.getTime() <= now.getTime()
}

export function toPlatformInvoiceResponse(
  invoice: PlatformInvoice,
  now: Date,
): PlatformInvoiceResponse {
  return {
    ...invoice,
    overdue: invoice.status === 'OPEN' && invoice.dueDate.getTime() < overdueCutoff(now).getTime(),
  }
}

export function toTrialTenantResponse(trial: FinanceTrialTenant): TrialTenantResponse {
  return {
    ...toPlatformTenantResponse(trial),
    trialEndsAt: trial.trialEndsAt,
    expired: trial.expired,
  }
}
