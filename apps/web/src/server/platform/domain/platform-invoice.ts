import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import type { ChargedPlatformTenant } from '../types/platform-tenant'
import type { InvoicePeriod, NewPlatformInvoice } from '../types/platform-invoice'
import { PLATFORM_TIME_ZONE } from './platform-calendar'

export const INVOICE_DUE_DAY = 10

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
