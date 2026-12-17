import type { ApiPlatformInvoice, PlatformInvoiceState } from '../types/platform-invoice'

export function invoiceState(invoice: ApiPlatformInvoice): PlatformInvoiceState {
  if (invoice.status === 'PAID') return 'PAID'
  return invoice.overdue ? 'OVERDUE' : 'OPEN'
}
