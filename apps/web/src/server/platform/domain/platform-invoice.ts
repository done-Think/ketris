import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { ChargedPlatformTenant, PlatformTenant } from '../types/platform-tenant'
import type {
  FinanceTrialTenant,
  InvoicePeriod,
  NewPlatformInvoice,
  PlatformInvoice,
  PlatformInvoiceResponse,
  TrialTenant,
  TrialTenantResponse,
} from '../types/platform-invoice'
import type { TenantStatusChange } from '../types/tenant-status-history'
import { monthBoundsInTimeZone, PLATFORM_TIME_ZONE } from './platform-calendar'
import { toPlatformTenantResponse } from './platform-tenant.entity'

export const PLATFORM_INVOICE_STATUSES = ['OPEN', 'PAID'] as const

export const INVOICE_DUE_DAY = 10

export const OVERDUE_TOLERANCE_DAYS = 3

export const TRIAL_ENDING_SOON_DAYS = 3

export const EXPIRED_TRIAL_WINDOW_DAYS = 30

function platformToday(now: Date): Date {
  return calendarDateInTimeZone(now, PLATFORM_TIME_ZONE)
}

function shiftDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days))
}

export function invoicePeriod(issuedAt: Date): InvoicePeriod {
  const today = platformToday(issuedAt)
  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  const dueMonth = today.getUTCDate() < INVOICE_DUE_DAY ? month : month + 1

  return {
    referenceMonth: new Date(Date.UTC(year, month, 1)),
    dueDate: new Date(Date.UTC(year, dueMonth, INVOICE_DUE_DAY)),
  }
}

export function billingMonthStart(now: Date): Date {
  return monthBoundsInTimeZone(now, PLATFORM_TIME_ZONE).start
}

export function tenantsActivatedSince(
  tenants: PlatformTenant[],
  statusChanges: TenantStatusChange[],
  since: Date,
): Set<string> {
  return new Set([
    ...tenants.filter((tenant) => tenant.createdAt >= since).map((tenant) => tenant.id),
    ...statusChanges
      .filter((change) => change.toStatus === 'ACTIVE' && change.changedAt >= since)
      .map((change) => change.tenantId),
  ])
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

export function draftInvoices(
  tenants: ChargedPlatformTenant[],
  period: InvoicePeriod,
): NewPlatformInvoice[] {
  return tenants.flatMap(({ id, accountType, monthlyCharge }) =>
    monthlyCharge
      ? [
          {
            tenantId: id,
            accountType,
            ...period,
            usage: monthlyCharge.usage,
            includedUnits: monthlyCharge.includedUnits,
            extraUnits: monthlyCharge.extraUnits,
            basePrice: monthlyCharge.basePrice,
            extraAmount: monthlyCharge.extraAmount,
            total: monthlyCharge.total,
          },
        ]
      : [],
  )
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
