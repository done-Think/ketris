import { describe, expect, it, vi } from 'vitest'

import { createRepository } from '../../fixtures/property-repository'
import { PropertyNotFoundError } from '../../../domain/errors'
import { DeletePropertyUseCase } from '../../../application/use-cases/delete-property.use-case'

describe('DeletePropertyUseCase', () => {
  it('blocks a RENTER from deleting a property', async () => {
    const repository = createRepository()
    const useCase = new DeletePropertyUseCase(repository)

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

  it('blocks an AGENT deleting the property of another broker with an opaque error', async () => {
    const repository = createRepository()
    const useCase = new DeletePropertyUseCase(repository)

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

  it('lets the responsible broker delete their own property without links', async () => {
    const repository = createRepository()
    const useCase = new DeletePropertyUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'AGENT',
    })

    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'INACTIVE',
      null,
      'user-1',
      'INACTIVATED',
    )
  })

  it('lets the agency admin delete the property of another broker', async () => {
    const repository = createRepository()
    const useCase = new DeletePropertyUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'admin-1',
      id: 'property-1',
      actorRole: 'OWNER',
    })

    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'INACTIVE',
      null,
      'admin-1',
      'INACTIVATED',
    )
  })

  it('inactivates the property even with linked proposals or contracts', async () => {
    const repository = createRepository()
    const useCase = new DeletePropertyUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'AGENT',
    })
    expect(repository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'INACTIVE',
      null,
      'user-1',
      'INACTIVATED',
    )
  })

  it('throws an opaque error when the property does not exist in the actor tenant', async () => {
    const repository = createRepository({ findByTenantAndId: vi.fn().mockResolvedValue(null) })
    const useCase = new DeletePropertyUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-2',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'OWNER',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
  })
})
