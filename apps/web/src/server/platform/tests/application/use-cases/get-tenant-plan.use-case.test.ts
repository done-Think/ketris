import { describe, expect, it, vi } from 'vitest'

import { RENTER_TENANT_SLUG } from '@shared/contracts/platform/system-tenants'
import type { UserRole } from '@shared/types/user-role'

import type { PlatformPlanRepository } from '../../../application/ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../../../application/ports/platform-tenant-repository.port'
import { GetTenantPlanUseCase } from '../../../application/use-cases/get-tenant-plan.use-case'
import { PlatformPlanNotFoundError } from '../../../domain/errors'
import type { PlatformPlan } from '../../../types/platform-plan'
import type { PlatformTenant } from '../../../types/platform-tenant'

const createdAt = new Date('2026-12-01T00:00:00.000Z')

function tenant(slug = 'imobiliaria-a'): PlatformTenant {
  return {
    id: 't1',
    name: 'Imobiliária A',
    slug,
    accountType: 'AGENCY',
    status: 'ACTIVE',
    canceledAt: null,
    billingExempt: false,
    createdAt,
  }
}

const agencyPlan: PlatformPlan = {
  accountType: 'AGENCY',
  monthlyPrice: 199.99,
  includedUnits: 10,
  extraUnitPrice: 19.99,
  createdAt,
  updatedAt: createdAt,
  updatedBy: null,
}

function createUseCase(found: PlatformTenant | null, plans: PlatformPlan[] = [agencyPlan]) {
  const tenants: PlatformTenantRepository = {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(found),
    updateAccount: vi.fn(),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn().mockResolvedValue(new Map([['t1', { properties: 3, brokers: 12 }]])),
  }
  const planRepository: PlatformPlanRepository = {
    findAll: vi.fn().mockResolvedValue(plans),
    update: vi.fn(),
  }

  return { useCase: new GetTenantPlanUseCase(tenants, planRepository), tenants }
}

describe('GetTenantPlanUseCase', () => {
  it('mostra ao dono o plano, o uso e a mensalidade só da conta dele', async () => {
    const { useCase, tenants } = createUseCase(tenant())

    const plan = await useCase.execute({ actorTenantId: 't1', actorRole: 'OWNER' })

    expect(plan).toMatchObject({
      accountType: 'AGENCY',
      status: 'ACTIVE',
      monthlyPrice: 199.99,
      extraUnitPrice: 19.99,
      capacity: {
        usageUnit: 'BROKERS',
        used: 12,
        includedUnits: 10,
        remainingUnits: 0,
        blocksOverage: false,
        state: 'LIMIT_REACHED',
      },
    })
    expect(plan.monthlyCharge.total).toBe(239.97)
    expect(tenants.findById).toHaveBeenCalledWith('t1')
    expect(tenants.countUsage).toHaveBeenCalledWith(['t1'])
  })

  it.each(['AGENT', 'PROPERTY_OWNER', 'RENTER'] as UserRole[])(
    'recusa %s sem ler a conta',
    async (actorRole) => {
      const { useCase, tenants } = createUseCase(tenant())

      await expect(useCase.execute({ actorTenantId: 't1', actorRole })).rejects.toMatchObject({
        status: 403,
      })
      expect(tenants.findById).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['o tenant de locatários', tenant(RENTER_TENANT_SLUG), [agencyPlan]],
    ['uma conta sem plano cadastrado', tenant(), []],
  ] as const)('devolve 404 para %s', async (_label, found, plans) => {
    const { useCase } = createUseCase(found, [...plans])

    await expect(
      useCase.execute({ actorTenantId: 't1', actorRole: 'OWNER' }),
    ).rejects.toBeInstanceOf(PlatformPlanNotFoundError)
  })
})
