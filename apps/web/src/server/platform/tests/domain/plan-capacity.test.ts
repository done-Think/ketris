import { describe, expect, it } from 'vitest'

import { allowsAdditionalUnits, planCapacity } from '../../domain/plan-capacity'
import type { PlatformPlan } from '../../types/platform-plan'

const updatedAt = new Date('2026-12-01T00:00:00.000Z')
const individual: PlatformPlan = {
  accountType: 'INDIVIDUAL',
  monthlyPrice: 49.99,
  includedUnits: 10,
  extraUnitPrice: 0,
  createdAt: updatedAt,
  updatedAt,
  updatedBy: null,
}
const agency: PlatformPlan = { ...individual, accountType: 'AGENCY', monthlyPrice: 199.99 }

describe('planCapacity', () => {
  it('counts properties for an individual and brokers for an agency', () => {
    const usage = { properties: 4, brokers: 9 }

    expect(planCapacity(individual, usage)).toMatchObject({
      usageUnit: 'PROPERTIES',
      used: 4,
      remainingUnits: 6,
    })
    expect(planCapacity(agency, usage)).toMatchObject({
      usageUnit: 'BROKERS',
      used: 9,
      remainingUnits: 1,
    })
  })

  it.each([
    [7, 'AVAILABLE'],
    [8, 'NEAR_LIMIT'],
    [10, 'LIMIT_REACHED'],
    [12, 'LIMIT_REACHED'],
  ] as const)('with %i of 10 properties the state is %s', (properties, state) => {
    expect(planCapacity(individual, { properties, brokers: 0 }).state).toBe(state)
  })

  it('warns when 1 unit is left, even below 80% of the plan', () => {
    const small = { ...individual, includedUnits: 3 }

    expect(planCapacity(small, { properties: 1, brokers: 0 }).state).toBe('AVAILABLE')
    expect(planCapacity(small, { properties: 2, brokers: 0 }).state).toBe('NEAR_LIMIT')
  })

  it('blocks the overage only in plans without a price per extra unit', () => {
    expect(planCapacity(individual, { properties: 0, brokers: 0 }).blocksOverage).toBe(true)
    expect(
      planCapacity({ ...individual, extraUnitPrice: 9.99 }, { properties: 0, brokers: 0 })
        .blocksOverage,
    ).toBe(false)
  })
})

describe('allowsAdditionalUnits', () => {
  it('allows units up to the plan size and rejects what goes over it', () => {
    const capacity = planCapacity(individual, { properties: 9, brokers: 0 })

    expect(allowsAdditionalUnits(capacity, 1)).toBe(true)
    expect(allowsAdditionalUnits(capacity, 2)).toBe(false)
    expect(allowsAdditionalUnits(planCapacity(individual, { properties: 10, brokers: 0 }), 1)).toBe(
      false,
    )
  })

  it('always allows when the plan charges the overage', () => {
    const capacity = planCapacity(
      { ...individual, extraUnitPrice: 9.99 },
      { properties: 50, brokers: 0 },
    )

    expect(capacity.state).toBe('LIMIT_REACHED')
    expect(allowsAdditionalUnits(capacity, 1)).toBe(true)
  })
})
