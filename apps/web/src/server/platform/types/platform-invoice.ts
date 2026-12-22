import type { PlatformTenant } from './platform-tenant'
import type { TenantAccountType } from './tenant-account'

export interface InvoicePeriod {
  referenceMonth: Date
  dueDate: Date
}

export interface NewPlatformInvoice extends InvoicePeriod {
  tenantId: string
  accountType: TenantAccountType
  usage: number
  includedUnits: number
  extraUnits: number
  basePrice: number
  extraAmount: number
  total: number
}

export interface TrialTenant extends PlatformTenant {
  trialEndsAt: Date
}

export interface PlatformBillingRunResult {
  trialsEnded: number
  invoicesCreated: number
  suspended: number
}
