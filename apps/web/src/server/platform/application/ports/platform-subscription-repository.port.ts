import type { NewPlatformInvoice, TrialTenant } from '../../types/platform-invoice'

export interface PlatformSubscriptionRepository {
  findTrialsEndingBy(limit: Date): Promise<TrialTenant[]>
  findBilledTenantIds(referenceMonth: Date): Promise<Set<string>>
  createInvoices(invoices: NewPlatformInvoice[]): Promise<number>
}
