import { describe, expect, it, vi } from 'vitest'

import { RENTER_TENANT_SLUG } from '@shared/contracts/platform/system-tenants'

import { PlanCapacityGuard } from '../../application/plan-capacity-guard'
import type { PlatformPlanRepository } from '../../application/ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../../application/ports/platform-tenant-repository.port'
import { PlanLimitReachedError } from '../../domain/errors'
import type { PlatformPlan, TenantUsage } from '../../types/platform-plan'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { TenantAccountType } from '../../types/tenant-account'

const createdAt = new Date('2026-12-01T00:00:00.000Z')

function tenant(accountType: TenantAccountType, slug = 'conta-a'): PlatformTenant {
  return {
    id: 't1',
    name: 'Conta A',
    slug,
    accountType,
    status: 'ACTIVE',
    canceledAt: null,
    createdAt,
  }
}

function plan(accountType: TenantAccountType, extraUnitPrice = 0): PlatformPlan {
  return {
    accountType,
    monthlyPrice: 49.99,
    includedUnits: 2,
    extraUnitPrice,
    createdAt,
    updatedAt: createdAt,
    updatedBy: null,
  }
}

function createGuard(
  found: PlatformTenant | null,
  plans: PlatformPlan[],
  usage: TenantUsage = { properties: 2, brokers: 2 },
) {
  const tenants: PlatformTenantRepository = {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(found),
    updateAccount: vi.fn(),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn().mockResolvedValue(new Map([['t1', usage]])),
  }
  const planRepository: PlatformPlanRepository = {
    findAll: vi.fn().mockResolvedValue(plans),
    update: vi.fn(),
  }

  return { guard: new PlanCapacityGuard(tenants, planRepository), tenants }
}

describe('PlanCapacityGuard', () => {
  it('lê a capacidade só com o uso do próprio tenant', async () => {
    const { guard, tenants } = createGuard(tenant('INDIVIDUAL'), [plan('INDIVIDUAL')], {
      properties: 1,
      brokers: 0,
    })

    expect(await guard.read('t1')).toMatchObject({
      usageUnit: 'PROPERTIES',
      used: 1,
      remainingUnits: 1,
      state: 'NEAR_LIMIT',
    })
    expect(tenants.countUsage).toHaveBeenCalledWith(['t1'])
  })

  it('recusa a unidade nova quando o plano sem excedente está cheio', async () => {
    const { guard } = createGuard(tenant('INDIVIDUAL'), [plan('INDIVIDUAL')])

    await expect(guard.assertAllows('t1', 'PROPERTIES', 1)).rejects.toBeInstanceOf(
      PlanLimitReachedError,
    )
    await expect(guard.assertAllows('t1', 'PROPERTIES', 0)).resolves.toBeUndefined()
  })

  it('recusa corretor novo na imobiliária cheia, sem limitar os imóveis dela', async () => {
    const { guard } = createGuard(tenant('AGENCY'), [plan('AGENCY')])

    await expect(guard.assertAllows('t1', 'BROKERS', 1)).rejects.toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      message: 'A conta atingiu o limite de corretores do plano.',
    })
    await expect(guard.assertAllows('t1', 'PROPERTIES', 1)).resolves.toBeUndefined()
  })

  it('não bloqueia quando o plano cobra o excedente', async () => {
    const { guard } = createGuard(tenant('BROKER'), [plan('BROKER', 9.99)], {
      properties: 30,
      brokers: 1,
    })

    await expect(guard.assertAllows('t1', 'PROPERTIES', 1)).resolves.toBeUndefined()
  })

  it.each([
    ['o tenant de locatários', tenant('AGENCY', RENTER_TENANT_SLUG), [plan('AGENCY')]],
    ['um tenant que não existe', null, [plan('AGENCY')]],
    ['uma conta sem plano cadastrado', tenant('AGENCY'), [plan('INDIVIDUAL')]],
  ] as const)('deixa de fora %s', async (_label, found, plans) => {
    const { guard } = createGuard(found, [...plans])

    expect(await guard.read('t1')).toBeNull()
    await expect(guard.assertAllows('t1', 'BROKERS', 1)).resolves.toBeUndefined()
  })
})
