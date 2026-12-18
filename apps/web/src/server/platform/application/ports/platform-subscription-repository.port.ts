import type {
  Delinquency,
  InvoicePayment,
  InvoiceReactivationRule,
  MarkPlatformInvoicePaidResult,
  NewPlatformInvoice,
  PlatformInvoice,
  TrialTenant,
} from '../../types/platform-invoice'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { NewTenantStatusChange } from '../../types/platform-tenant-repository'

export interface PlatformSubscriptionRepository {
  findTrialsEndingBetween(since: Date, limit: Date): Promise<TrialTenant[]>
  findBilledTenantIds(referenceMonth: Date): Promise<Set<string>>
  createInvoices(invoices: NewPlatformInvoice[]): Promise<number>
  findTenantIdsWithOpenInvoicesDueBefore(cutoff: Date): Promise<Set<string>>
  suspendForNonpayment(
    tenantId: string,
    cutoff: Date,
    statusChange: NewTenantStatusChange,
  ): Promise<PlatformTenant | null>
  findInvoice(tenantId: string, invoiceId: string): Promise<PlatformInvoice | null>
  markInvoicePaid(
    tenantId: string,
    invoiceId: string,
    payment: InvoicePayment,
    reactivation: InvoiceReactivationRule,
  ): Promise<MarkPlatformInvoicePaidResult | null>
  summarizeOpenInvoicesDueBefore(cutoff: Date): Promise<Delinquency>
  findInvoicesByTenant(tenantId: string): Promise<PlatformInvoice[]>
}
