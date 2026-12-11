import type {
  Delinquency,
  InvoicePayment,
  MarkPlatformInvoicePaidResult,
  NewPlatformInvoice,
  PlatformInvoice,
  TrialTenant,
} from '../../types/platform-invoice'
import type {
  LatestTenantStatusChange,
  TenantAccountUpdate,
} from '../../types/platform-tenant-repository'

export interface PlatformSubscriptionRepository {
  findTrialsEndingBy(limit: Date): Promise<TrialTenant[]>
  findBilledTenantIds(referenceMonth: Date): Promise<Set<string>>
  createInvoices(invoices: NewPlatformInvoice[]): Promise<number>
  findTenantIdsWithOpenInvoicesDueBefore(cutoff: Date): Promise<Set<string>>
  hasOpenInvoiceDueBefore(tenantId: string, cutoff: Date, exceptInvoiceId: string): Promise<boolean>
  findInvoice(tenantId: string, invoiceId: string): Promise<PlatformInvoice | null>
  markInvoicePaid(
    tenantId: string,
    invoiceId: string,
    payment: InvoicePayment,
    reactivation: TenantAccountUpdate | null,
  ): Promise<MarkPlatformInvoicePaidResult | null>
  findLatestStatusChange(tenantId: string): Promise<LatestTenantStatusChange | null>
  summarizeOpenInvoicesDueBefore(cutoff: Date): Promise<Delinquency>
  findInvoicesByTenant(tenantId: string): Promise<PlatformInvoice[]>
}
