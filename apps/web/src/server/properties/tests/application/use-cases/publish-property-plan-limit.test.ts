import { describe, expect, it, vi } from 'vitest'

import { PlanLimitReachedError, TrialExpiredError } from '@server/platform/domain/errors'

import type { PropertyPlanCapacity } from '../../../application/ports/property-plan-capacity.port'
import type { PropertyRepository } from '../../../application/ports/property-repository.port'
import { PublishPropertyUseCase } from '../../../application/use-cases/publish-property.use-case'
import type { PropertyStatus } from '../../../types/property'
import { historyProperty } from '../../fixtures/history-property'
import { createSubscriptionAccess } from '../../fixtures/property-subscription-access'

function createRepository(status: PropertyStatus): PropertyRepository {
  return {
    create: vi.fn(),
    listPage: vi.fn(),
    findByTenantAndId: vi.fn().mockResolvedValue({ ...historyProperty, status }),
    update: vi.fn(),
    setStatus: vi.fn().mockResolvedValue({ ...historyProperty, status: 'PUBLISHED' }),
    findRenterContractProperty: vi.fn(),
  }
}

const input = {
  actorTenantId: 'agency',
  actorId: 'owner-1',
  actorRole: 'OWNER' as const,
  id: 'property',
}

describe('PublishPropertyUseCase e o limite do plano', () => {
  it('recusa republicar um imóvel inativo quando a conta atingiu o limite de imóveis', async () => {
    const repository = createRepository('INACTIVE')
    const planCapacity: PropertyPlanCapacity = {
      assertCanAddProperty: vi.fn().mockRejectedValue(new PlanLimitReachedError('PROPERTIES')),
      assertCanPublishProperty: vi.fn(),
    }

    await expect(
      new PublishPropertyUseCase(repository, planCapacity, createSubscriptionAccess()).execute(
        input,
      ),
    ).rejects.toMatchObject({ status: 409, code: 'PLAN_LIMIT_REACHED' })
    expect(planCapacity.assertCanAddProperty).toHaveBeenCalledWith('agency')
    expect(repository.setStatus).not.toHaveBeenCalled()
  })

  it('republica o imóvel inativo quando o plano ainda comporta mais um', async () => {
    const repository = createRepository('INACTIVE')
    const planCapacity = {
      assertCanAddProperty: vi.fn().mockResolvedValue(undefined),
      assertCanPublishProperty: vi.fn(),
    }

    await new PublishPropertyUseCase(repository, planCapacity, createSubscriptionAccess()).execute(
      input,
    )

    expect(planCapacity.assertCanAddProperty).toHaveBeenCalledWith('agency')
    expect(repository.setStatus).toHaveBeenCalledOnce()
  })

  it('não consulta o limite para publicar um rascunho, que já conta no uso', async () => {
    const repository = createRepository('DRAFT')
    const planCapacity = {
      assertCanAddProperty: vi.fn(),
      assertCanPublishProperty: vi.fn().mockResolvedValue(undefined),
    }

    await new PublishPropertyUseCase(repository, planCapacity, createSubscriptionAccess()).execute(
      input,
    )

    expect(planCapacity.assertCanAddProperty).not.toHaveBeenCalled()
    expect(planCapacity.assertCanPublishProperty).toHaveBeenCalledWith('agency')
    expect(repository.setStatus).toHaveBeenCalledOnce()
  })

  it('recusa publicar o rascunho quando o teste grátis venceu', async () => {
    const repository = createRepository('DRAFT')
    const planCapacity = {
      assertCanAddProperty: vi.fn(),
      assertCanPublishProperty: vi.fn().mockRejectedValue(new TrialExpiredError()),
    }

    await expect(
      new PublishPropertyUseCase(repository, planCapacity, createSubscriptionAccess()).execute(
        input,
      ),
    ).rejects.toMatchObject({ status: 409, code: 'TRIAL_EXPIRED' })
    expect(repository.setStatus).not.toHaveBeenCalled()
  })
})
