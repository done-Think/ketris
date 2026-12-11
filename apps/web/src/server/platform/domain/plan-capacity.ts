import type { PlanCapacity, PlanCapacityState } from '../types/plan-capacity'
import type { PlatformPlan, TenantUsage } from '../types/platform-plan'
import { usageUnitFor, usedUnits } from './platform-plan'

const NEAR_LIMIT_RATIO = 0.8
const NEAR_LIMIT_REMAINING_UNITS = 1

function capacityState(used: number, includedUnits: number): PlanCapacityState {
  if (used >= includedUnits) return 'LIMIT_REACHED'
  const nearLimit =
    used >= includedUnits * NEAR_LIMIT_RATIO || includedUnits - used <= NEAR_LIMIT_REMAINING_UNITS
  return nearLimit ? 'NEAR_LIMIT' : 'AVAILABLE'
}

export function planCapacity(plan: PlatformPlan, usage: TenantUsage): PlanCapacity {
  const usageUnit = usageUnitFor(plan.accountType)
  const used = usedUnits(usageUnit, usage)

  return {
    usageUnit,
    used,
    includedUnits: plan.includedUnits,
    remainingUnits: Math.max(0, plan.includedUnits - used),
    blocksOverage: plan.extraUnitPrice === 0,
    state: capacityState(used, plan.includedUnits),
  }
}

export function allowsAdditionalUnits(capacity: PlanCapacity, additionalUnits: number): boolean {
  return !capacity.blocksOverage || capacity.used + additionalUnits <= capacity.includedUnits
}
