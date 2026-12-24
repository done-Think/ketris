import { platformContainer } from '../container'
import type { PlanUsageUnit } from '../types/platform-plan'

export function assertPlanAllowsUnits(
  tenantId: string,
  usageUnit: PlanUsageUnit,
  additionalUnits: number,
): Promise<void> {
  return platformContainer.planCapacityGuard.assertAllows(tenantId, usageUnit, additionalUnits)
}

export function assertTrialActive(tenantId: string): Promise<void> {
  return platformContainer.planCapacityGuard.assertTrialActive(tenantId)
}
