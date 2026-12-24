import { assertTenantCanPublish } from '@server/platform/public/subscription-access'
import type { PropertySubscriptionAccess } from '../application/ports/property-subscription-access.port'

export class PlatformPropertySubscriptionAccess implements PropertySubscriptionAccess {
  assertCanPublish(tenantId: string) {
    return assertTenantCanPublish(tenantId)
  }
}
