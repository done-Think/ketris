import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { ChargedPlatformTenant, PlatformTenant } from '../types/platform-tenant'
import type {
  InvoicePeriod,
  NewPlatformInvoice,
  PlatformInvoice,
  PlatformInvoiceResponse,
} from '../types/platform-invoice'
import type { TenantStatusChange } from '../types/tenant-status-history'
import { monthBoundsInTimeZone, PLATFORM_TIME_ZONE } from './platform-calendar'

export const PLATFORM_INVOICE_STATUSES = ['OPEN', 'PAID'] as const

export const INVOICE_DUE_DAY = 10

export const OVERDUE_TOLERANCE_DAYS = 10

export function invoicePeriod(issuedAt: Date): InvoicePeriod {
  const today = calendarDateInTimeZone(issuedAt, PLATFORM_TIME_ZONE)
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

export function suspensionCutoff(now: Date): Date {
  const today = calendarDateInTimeZone(now, PLATFORM_TIME_ZONE)

  return new Date(
    Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate() - OVERDUE_TOLERANCE_DAYS,
    ),
  )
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
  const today = calendarDateInTimeZone(now, PLATFORM_TIME_ZONE)

  return {
    ...invoice,
    overdue: invoice.status === 'OPEN' && invoice.dueDate.getTime() < today.getTime(),
  }
}
