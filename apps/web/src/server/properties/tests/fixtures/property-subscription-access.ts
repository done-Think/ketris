import { vi } from 'vitest'
import type { PropertySubscriptionAccess } from '../../application/ports/property-subscription-access.port'

export function createSubscriptionAccess(
  overrides: Partial<PropertySubscriptionAccess> = {},
): PropertySubscriptionAccess {
  return { assertCanPublish: vi.fn().mockResolvedValue(undefined), ...overrides }
}
