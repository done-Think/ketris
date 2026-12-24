import { vi } from 'vitest'
import type { PropertyPlanCapacity } from '../../application/ports/property-plan-capacity.port'

export function createPlanCapacity(): PropertyPlanCapacity {
  return {
    assertCanAddProperty: vi.fn().mockResolvedValue(undefined),
    assertCanPublishProperty: vi.fn().mockResolvedValue(undefined),
  }
}
