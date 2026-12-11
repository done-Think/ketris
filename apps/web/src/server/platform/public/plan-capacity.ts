import { platformContainer } from '../container'
import type { PlanCapacity } from '../types/plan-capacity'
import type { PlanUsageUnit } from '../types/platform-plan'

export { PlanLimitReachedError } from '../domain/errors'
export type { PlanCapacity, PlanCapacityState } from '../types/plan-capacity'
export type { PlanUsageUnit } from '../types/platform-plan'

export function readPlanCapacity(tenantId: string): Promise<PlanCapacity | null> {
  return platformContainer.planCapacityGuard.read(tenantId)
}

export function assertPlanAllowsUnits(
  tenantId: string,
  usageUnit: PlanUsageUnit,
  additionalUnits: number,
): Promise<void> {
  return platformContainer.planCapacityGuard.assertAllows(tenantId, usageUnit, additionalUnits)
}
