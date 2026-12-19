import { TenantNotFoundError } from '../domain/errors'
import { hasActiveSubscription } from '../domain/tenant-subscription'
import type { PlatformTenant } from '../types/platform-tenant'
import type { TenantSubscriptionState } from '../types/tenant-subscription'
import type { PlatformTenantRepository } from './ports/platform-tenant-repository.port'
import type {
  StoredTenantSubscription,
  TenantSubscriptionRepository,
} from './ports/tenant-subscription-repository.port'

export function toSubscriptionState(
  tenant: PlatformTenant,
  subscription: StoredTenantSubscription | null,
  paymentAvailable: boolean,
): TenantSubscriptionState {
  const active = hasActiveSubscription(tenant.status)
  const keepsPrice = active || subscription?.accountType === tenant.accountType

  return {
    active,
    status: subscription?.status ?? 'NONE',
    monthlyPrice: keepsPrice ? (subscription?.monthlyPrice ?? null) : null,
    paymentAvailable,
  }
}

export async function loadTenantSubscription(
  tenants: PlatformTenantRepository,
  subscriptions: TenantSubscriptionRepository,
  tenantId: string,
) {
  const [tenant, subscription] = await Promise.all([
    tenants.findById(tenantId),
    subscriptions.findByTenant(tenantId),
  ])
  if (!tenant) throw new TenantNotFoundError()
  return { tenant, subscription }
}
