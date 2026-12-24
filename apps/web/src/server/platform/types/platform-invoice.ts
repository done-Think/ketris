import type { PLATFORM_INVOICE_STATUSES } from '../domain/platform-invoice'
import type { PlatformTenant, PlatformTenantResponse } from './platform-tenant'
import type { LatestTenantStatusChange, TenantAccountUpdate } from './platform-tenant-repository'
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

export type PlatformInvoiceStatus = (typeof PLATFORM_INVOICE_STATUSES)[number]

export interface PlatformInvoice extends NewPlatformInvoice {
  id: string
  status: PlatformInvoiceStatus
  paidAt: Date | null
  paidByName: string | null
  createdAt: Date
}

export interface PlatformInvoiceResponse extends PlatformInvoice {
  overdue: boolean
}

export interface InvoicePayment {
  paidAt: Date
  paidById: string
  paidByName: string
}

export interface TrialTenant extends PlatformTenant {
  trialEndsAt: Date
}

export interface FinanceTrialTenant extends TrialTenant {
  expired: boolean
}

export interface PlatformBillingRunResult {
  invoicesCreated: number
  suspended: number
}

export interface Delinquency {
  accounts: number
  amount: number
}

export interface TrialTenantResponse extends PlatformTenantResponse {
  trialEndsAt: Date
  expired: boolean
}

export interface MarkPlatformInvoicePaidInput {
  tenantId: string
  invoiceId: string
  actor: { id: string; name: string }
}

export interface MarkPlatformInvoicePaidResult {
  invoice: PlatformInvoice
  tenant: PlatformTenant
}

export interface PaidInvoiceAccountState {
  tenant: PlatformTenant
  latestStatusChange: LatestTenantStatusChange | null
  hasOverdueInvoice: boolean
}

export interface InvoiceReactivationRule {
  overdueCutoff: Date
  decide(state: PaidInvoiceAccountState): TenantAccountUpdate | null
}
