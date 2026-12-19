import type { PlatformInvoiceState } from '../types/platform-invoice'

export const invoiceStateChipColor: Record<PlatformInvoiceState, 'success' | 'error' | 'default'> =
  {
    PAID: 'success',
    OVERDUE: 'error',
    OPEN: 'default',
  }
