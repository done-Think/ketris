import type { UserDeactivationHook } from '@server/auth/types/user-deactivation-hook'
import { revokePropertyBrokerAccess } from '@server/properties/public/property-access'

/**
 * Composition root for what must happen when a user leaves the broker role or is deactivated.
 * It is the only place that knows both auth and properties, so neither imports the other.
 */
export const userDeactivationHooks: readonly UserDeactivationHook[] = [
  (tx, { tenantId, userId, actorId }) => revokePropertyBrokerAccess(tx, tenantId, userId, actorId),
]
