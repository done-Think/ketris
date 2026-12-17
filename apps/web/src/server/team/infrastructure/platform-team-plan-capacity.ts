import { assertPlanAllowsUnits } from '@server/platform/public/plan-capacity'
import type { TeamPlanCapacity } from '../application/ports/team-plan-capacity.port'

export class PlatformTeamPlanCapacity implements TeamPlanCapacity {
  assertCanAddBroker(tenantId: string) {
    return assertPlanAllowsUnits(tenantId, 'BROKERS', 1)
  }
}
