import type { PlanUsageUnit } from './platform-plan'

export type PlanCapacityState = 'AVAILABLE' | 'NEAR_LIMIT' | 'LIMIT_REACHED'

export interface PlanCapacity {
  usageUnit: PlanUsageUnit
  used: number
  includedUnits: number
  remainingUnits: number
  blocksOverage: boolean
  state: PlanCapacityState
}
