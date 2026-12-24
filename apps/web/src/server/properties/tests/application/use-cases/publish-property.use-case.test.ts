import { describe, expect, it, vi } from 'vitest'

import { createPlanCapacity } from '../../fixtures/property-plan-capacity'
import { createSubscriptionAccess } from '../../fixtures/property-subscription-access'
import { createRepository, property } from '../../fixtures/property-repository'
import {
  PropertyNotFoundError,
  PropertyPublishStatusNotAllowedError,
  PropertyPublishValidationError,
} from '../../../domain/errors'
import type { Property } from '../../../types/property'
import { PublishPropertyUseCase } from '../../../application/use-cases/publish-property.use-case'

describe('PublishPropertyUseCase', () => {
  it('publishes a complete property', async () => {
    const publishedAt = new Date('2026-08-02T00:00:00.000Z')
    const repository = createRepository()
    const useCase = new PublishPropertyUseCase(
      repository,
      createPlanCapacity(),
      createSubscriptionAccess(),
    )

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'OWNER',
      publishedAt,
    })

    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'PUBLISHED',
      publishedAt,
      'user-1',
    )
  })

  it('blocks publication without address and media', async () => {
    const incompleteProperty: Property = { ...property, address: null, media: [] }
    const repository = createRepository({
      findByTenantAndId: vi.fn().mockResolvedValue(incompleteProperty),
    })
    const useCase = new PublishPropertyUseCase(
      repository,
      createPlanCapacity(),
      createSubscriptionAccess(),
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'OWNER',
      }),
    ).rejects.toThrow(PropertyPublishValidationError)
    expect(repository.setStatus).not.toHaveBeenCalled()
  })

  it.each(['RENTED', 'SOLD', 'PUBLISHED'] as const)(
    'does not publish a property with status %s',
    async (status) => {
      const repository = createRepository({
        findByTenantAndId: vi.fn().mockResolvedValue({ ...property, status }),
      })

      await expect(
        new PublishPropertyUseCase(
          repository,
          createPlanCapacity(),
          createSubscriptionAccess(),
        ).execute({
          actorTenantId: 'tenant-1',
          actorId: 'user-1',
          id: 'property-1',
          actorRole: 'OWNER',
        }),
      ).rejects.toThrow(PropertyPublishStatusNotAllowedError)
      expect(repository.setStatus).not.toHaveBeenCalled()
    },
  )

  it('publishes an inactive property again', async () => {
    const repository = createRepository({
      findByTenantAndId: vi.fn().mockResolvedValue({ ...property, status: 'INACTIVE' }),
    })

    await new PublishPropertyUseCase(
      repository,
      createPlanCapacity(),
      createSubscriptionAccess(),
    ).execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'OWNER',
    })

    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'PUBLISHED',
      expect.any(Date),
      'user-1',
    )
  })

  it('blocks a RENTER from publishing a property', async () => {
    const repository = createRepository()
    const useCase = new PublishPropertyUseCase(
      repository,
      createPlanCapacity(),
      createSubscriptionAccess(),
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'renter-1',
        id: 'property-1',
        actorRole: 'RENTER',
      }),
    ).rejects.toThrow('Só a equipe da imobiliária e o proprietário gerenciam imóveis.')
    expect(repository.findByTenantAndId).not.toHaveBeenCalled()
  })

  it('blocks an AGENT publishing the property of another broker with an opaque error', async () => {
    const repository = createRepository()
    const useCase = new PublishPropertyUseCase(
      repository,
      createPlanCapacity(),
      createSubscriptionAccess(),
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'outro-agente',
        id: 'property-1',
        actorRole: 'AGENT',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
    expect(repository.setStatus).not.toHaveBeenCalled()
  })
  it('publishes only when the account subscription allows it', async () => {
    const repository = createRepository()
    const subscriptionAccess = createSubscriptionAccess()

    await new PublishPropertyUseCase(repository, createPlanCapacity(), subscriptionAccess).execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'OWNER',
    })

    expect(subscriptionAccess.assertCanPublish).toHaveBeenCalledWith('tenant-1')
  })

  it('keeps the draft when the account has no active subscription', async () => {
    const subscriptionRequired = new Error('subscription required')
    const repository = createRepository()
    const subscriptionAccess = createSubscriptionAccess({
      assertCanPublish: vi.fn().mockRejectedValue(subscriptionRequired),
    })

    await expect(
      new PublishPropertyUseCase(repository, createPlanCapacity(), subscriptionAccess).execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'OWNER',
      }),
    ).rejects.toBe(subscriptionRequired)
    expect(repository.setStatus).not.toHaveBeenCalled()
  })

  it('reports missing fields before the subscription', async () => {
    const repository = createRepository({
      findByTenantAndId: vi.fn().mockResolvedValue({ ...property, address: null, media: [] }),
    })
    const subscriptionAccess = createSubscriptionAccess({
      assertCanPublish: vi.fn().mockRejectedValue(new Error('subscription required')),
    })

    await expect(
      new PublishPropertyUseCase(repository, createPlanCapacity(), subscriptionAccess).execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'OWNER',
      }),
    ).rejects.toThrow(PropertyPublishValidationError)
    expect(subscriptionAccess.assertCanPublish).not.toHaveBeenCalled()
  })

  it('checks permissions before the subscription', async () => {
    const subscriptionAccess = createSubscriptionAccess()

    await expect(
      new PublishPropertyUseCase(
        createRepository(),
        createPlanCapacity(),
        subscriptionAccess,
      ).execute({
        actorTenantId: 'tenant-1',
        actorId: 'outro-agente',
        id: 'property-1',
        actorRole: 'AGENT',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
    expect(subscriptionAccess.assertCanPublish).not.toHaveBeenCalled()
  })
})
