import { TenantNotFoundError } from '../../domain/errors'
import type { PlatformInvoice } from '../../types/platform-invoice'
import type { PlatformSubscriptionRepository } from '../ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'

export class ListTenantInvoicesUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly subscriptions: PlatformSubscriptionRepository,
  ) {}

  async execute(tenantId: string): Promise<PlatformInvoice[]> {
    const tenant = await this.tenants.findById(tenantId)
    if (!tenant) throw new TenantNotFoundError()

    return this.subscriptions.findInvoicesByTenant(tenant.id)
  }
}
