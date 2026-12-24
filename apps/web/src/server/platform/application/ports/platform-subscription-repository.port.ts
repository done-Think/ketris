import type {
  Delinquency,
  InvoicePayment,
  InvoiceReactivationRule,
  MarkPlatformInvoicePaidResult,
  PlatformInvoice,
  TrialTenant,
} from '../../types/platform-invoice'

export interface PlatformSubscriptionRepository {
  findTrialsEndingBetween(since: Date, limit: Date): Promise<TrialTenant[]>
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
