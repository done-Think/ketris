import type {
  TenantSubscriptionActor,
  TenantSubscriptionState,
} from '../../types/tenant-subscription'
import { assertSubscriptionManager } from '../assert-subscription-manager'
import { loadTenantSubscription, toSubscriptionState } from '../load-tenant-subscription-state'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { TenantSubscriptionRepository } from '../ports/tenant-subscription-repository.port'

export class GetTenantSubscriptionUseCase {
  constructor(
    private readonly tenants: PlatformTenantRepository,
    private readonly subscriptions: TenantSubscriptionRepository,
    private readonly paymentAvailable: () => boolean,
  ) {}

  async execute(input: TenantSubscriptionActor): Promise<TenantSubscriptionState> {
    assertSubscriptionManager(input.actorRole)
    const { tenant, subscription } = await loadTenantSubscription(
      this.tenants,
      this.subscriptions,
      input.actorTenantId,
    )
    return toSubscriptionState(tenant, subscription, this.paymentAvailable())
  }
}
