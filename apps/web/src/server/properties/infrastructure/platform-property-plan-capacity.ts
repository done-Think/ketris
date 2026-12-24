import { assertPlanAllowsUnits, assertTrialActive } from '@server/platform/public/plan-capacity'
import type { PropertyPlanCapacity } from '../application/ports/property-plan-capacity.port'

export class PlatformPropertyPlanCapacity implements PropertyPlanCapacity {
  assertCanAddProperty(tenantId: string) {
    return assertPlanAllowsUnits(tenantId, 'PROPERTIES', 1)
  }

  assertCanPublishProperty(tenantId: string) {
    return assertTrialActive(tenantId)
  }
}
