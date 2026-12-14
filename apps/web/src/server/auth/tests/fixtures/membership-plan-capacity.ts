import { vi } from 'vitest'

import type { MembershipPlanCapacity } from '../../application/ports/membership-plan-capacity.port'

export function createMembershipPlanCapacity(
  assertCanAddBroker: MembershipPlanCapacity['assertCanAddBroker'] = vi
    .fn()
    .mockResolvedValue(undefined),
): MembershipPlanCapacity {
  return { assertCanAddBroker }
}
