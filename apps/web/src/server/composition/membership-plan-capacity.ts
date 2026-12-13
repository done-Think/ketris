import type { MembershipPlanCapacity } from '@server/auth/application/ports/membership-plan-capacity.port'
import { assertPlanAllowsUnits } from '@server/platform/public/plan-capacity'

export const membershipPlanCapacity: MembershipPlanCapacity = {
  assertCanAddBroker: (tenantId) => assertPlanAllowsUnits(tenantId, 'BROKERS', 1),
}
