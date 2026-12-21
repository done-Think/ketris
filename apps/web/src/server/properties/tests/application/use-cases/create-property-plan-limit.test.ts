import { describe, expect, it, vi } from 'vitest'

import { PlanLimitReachedError } from '@server/platform/domain/errors'

import type { PropertyPlanCapacity } from '../../../application/ports/property-plan-capacity.port'
import type { PropertyRepository } from '../../../application/ports/property-repository.port'
import { CreatePropertyUseCase } from '../../../application/use-cases/create-property.use-case'
import type { CreatePropertyInput } from '../../../types/use-case-inputs'
import { historyProperty } from '../../fixtures/history-property'
import { createOwnerDirectory } from '../../fixtures/property-owner-directory'

function createRepository(): PropertyRepository {
  return {
    create: vi.fn().mockResolvedValue(historyProperty),
    listPage: vi.fn(),
    findByTenantAndId: vi.fn(),
    update: vi.fn(),
    setStatus: vi.fn(),
    findRenterContractProperty: vi.fn(),
  }
}

function createUseCase(repository: PropertyRepository, planCapacity: PropertyPlanCapacity) {
  return new CreatePropertyUseCase(repository, createOwnerDirectory(), planCapacity)
}

const input = (actorRole: CreatePropertyInput['actorRole']): CreatePropertyInput => ({
  actorTenantId: 'tenant-1',
  actorUserId: 'user-1',
  actorRole,
  title: 'Casa com quintal',
  purpose: 'RENT',
  type: 'HOUSE',
  price: 3200,
})

describe('CreatePropertyUseCase and the plan limit', () => {
  it.each(['OWNER', 'AGENT', 'PROPERTY_OWNER'] as const)(
    'rejects a new property from %s when the account reached the property limit of the plan',
    async (actorRole) => {
      const repository = createRepository()
      const planCapacity = {
        assertCanAddProperty: vi.fn().mockRejectedValue(new PlanLimitReachedError('PROPERTIES')),
        assertCanPublishProperty: vi.fn(),
      }

      await expect(
        createUseCase(repository, planCapacity).execute(input(actorRole)),
      ).rejects.toMatchObject({
        status: 409,
        code: 'PLAN_LIMIT_REACHED',
        message: 'A conta atingiu o limite de imóveis do plano.',
      })
      expect(planCapacity.assertCanAddProperty).toHaveBeenCalledWith('tenant-1')
      expect(repository.create).not.toHaveBeenCalled()
    },
  )

  it('creates the property when the plan still has room for one more', async () => {
    const repository = createRepository()
    const planCapacity = {
      assertCanAddProperty: vi.fn().mockResolvedValue(undefined),
      assertCanPublishProperty: vi.fn(),
    }

    await createUseCase(repository, planCapacity).execute(input('OWNER'))

    expect(repository.create).toHaveBeenCalledOnce()
  })

  it('does not check the plan for an actor who cannot create properties', () => {
    const repository = createRepository()
    const planCapacity = { assertCanAddProperty: vi.fn(), assertCanPublishProperty: vi.fn() }

    expect(() => createUseCase(repository, planCapacity).execute(input('RENTER'))).toThrow(
      'Só a equipe da imobiliária e o proprietário gerenciam imóveis.',
    )
    expect(planCapacity.assertCanAddProperty).not.toHaveBeenCalled()
  })
})
