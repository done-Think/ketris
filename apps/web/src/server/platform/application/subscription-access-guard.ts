import { SubscriptionRequiredError } from '../domain/errors'
import { hasActiveSubscription } from '../domain/tenant-subscription'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'

export class SubscriptionAccessGuard {
  constructor(private readonly tenants: PlatformTenantRepository) {}

  async assertCanPublish(tenantId: string): Promise<void> {
    const tenant = await this.tenants.findById(tenantId)
    if (!tenant || !hasActiveSubscription(tenant.status)) throw new SubscriptionRequiredError()
  }
}
