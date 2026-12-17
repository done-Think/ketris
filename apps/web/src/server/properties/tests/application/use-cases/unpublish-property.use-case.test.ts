import { describe, expect, it, vi } from 'vitest'

import { createRepository, property } from '../../fixtures/property-repository'
import { PropertyNotFoundError, PropertyPublicationForbiddenError } from '../../../domain/errors'
import { DeletePropertyUseCase } from '../../../application/use-cases/delete-property.use-case'
import { UnpublishPropertyUseCase } from '../../../application/use-cases/unpublish-property.use-case'

describe('UnpublishPropertyUseCase', () => {
  it('blocks both unpublishing and the equivalent inactivation for the responsible agency broker', async () => {
    const repository = createRepository({
      findByTenantAndId: vi
        .fn()
        .mockResolvedValue({ ...property, agencyManaged: true, status: 'PUBLISHED' }),
    })
    const input = {
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'AGENT' as const,
      id: property.id,
    }
    await expect(new UnpublishPropertyUseCase(repository).execute(input)).rejects.toThrow(
      PropertyPublicationForbiddenError,
    )
    await expect(new DeletePropertyUseCase(repository).execute(input)).rejects.toThrow(
      PropertyPublicationForbiddenError,
    )
    expect(repository.setStatus).not.toHaveBeenCalled()
  })

  it('preserves manager authority and independent broker unpublishing', async () => {
    for (const [agencyManaged, actorRole] of [
      [true, 'OWNER'],
      [false, 'AGENT'],
    ] as const) {
      const repository = createRepository({
        findByTenantAndId: vi
          .fn()
          .mockResolvedValue({ ...property, agencyManaged, status: 'PUBLISHED' }),
      })
      await new UnpublishPropertyUseCase(repository).execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole,
        id: property.id,
      })
      expect(repository.setStatus).toHaveBeenCalledOnce()
    }
  })

  it('unpublishes a property by moving its status to inactive', async () => {
    const repository = createRepository()
    const useCase = new UnpublishPropertyUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'OWNER',
    })

    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'INACTIVE',
      null,
      'user-1',
      'UNPUBLISHED',
    )
  })

  it('blocks a RENTER from unpublishing a property', async () => {
    const repository = createRepository()
    const useCase = new UnpublishPropertyUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'renter-1',
        id: 'property-1',
        actorRole: 'RENTER',
      }),
    ).rejects.toThrow('Só a equipe da imobiliária e o proprietário gerenciam imóveis.')
    expect(repository.setStatus).not.toHaveBeenCalled()
  })

  it('blocks an AGENT unpublishing the property of another broker with an opaque error', async () => {
    const repository = createRepository()
    const useCase = new UnpublishPropertyUseCase(repository)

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
})
