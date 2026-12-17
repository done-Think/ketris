import type { NewPlatformInvoice, TrialTenant } from '../../types/platform-invoice'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { NewTenantStatusChange } from '../../types/platform-tenant-repository'

export interface PlatformSubscriptionRepository {
  findTrialsEndingBy(limit: Date): Promise<TrialTenant[]>
  findBilledTenantIds(referenceMonth: Date): Promise<Set<string>>
  createInvoices(invoices: NewPlatformInvoice[]): Promise<number>
  findTenantIdsWithOpenInvoicesDueBefore(cutoff: Date): Promise<Set<string>>
  suspendForNonpayment(
    tenantId: string,
    cutoff: Date,
    statusChange: NewTenantStatusChange,
  ): Promise<PlatformTenant | null>
}
