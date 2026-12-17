import { describe, expect, it, vi } from 'vitest'

import { createOwnerDirectory } from '../../fixtures/property-owner-directory'
import { createRepository, property } from '../../fixtures/property-repository'
import { PropertyNotFoundError } from '../../../domain/errors'
import { UpdatePropertyUseCase } from '../../../application/use-cases/update-property.use-case'

describe('UpdatePropertyUseCase', () => {
  it('geocodes a changed address instead of retaining its old coordinates', async () => {
    const oldAddress = { ...property.address!, latitude: -23.55, longitude: -46.63 }
    const repository = createRepository({
      findByTenantAndId: vi.fn().mockResolvedValue({ ...property, address: oldAddress }),
    })
    const geocoder = {
      locate: vi.fn().mockResolvedValue({
        status: 'found',
        coordinates: { latitude: -22.43, longitude: -45.45 },
      }),
    }
    const saved = await new UpdatePropertyUseCase(
      repository,
      createOwnerDirectory(),
      geocoder,
    ).execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'AGENT',
      id: property.id,
      address: { ...oldAddress, city: 'Itajubá', state: 'MG' },
    })
    expect(geocoder.locate).toHaveBeenCalled()
    expect(repository.update).toHaveBeenCalledWith(
      'tenant-1',
      property.id,
      expect.objectContaining({
        address: expect.objectContaining({ city: 'Itajubá', latitude: -22.43, longitude: -45.45 }),
      }),
      'user-1',
    )
    expect(saved.locationPending).toBe(false)
  })

  it('updates a property only within the actor tenant', async () => {
    const repository = createRepository()
    const useCase = new UpdatePropertyUseCase(repository, createOwnerDirectory())

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      id: 'property-1',
      actorRole: 'OWNER',
      title: 'Novo título',
    })

    expect(repository.update).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      expect.objectContaining({ title: 'Novo título' }),
      'user-1',
    )
  })

  it('throws an opaque error when a property of another tenant is not found', async () => {
    const repository = createRepository({ findByTenantAndId: vi.fn().mockResolvedValue(null) })
    const useCase = new UpdatePropertyUseCase(repository, createOwnerDirectory())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-2',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'OWNER',
        title: 'Novo título',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
  })

  it('blocks a RENTER from updating a property', async () => {
    const repository = createRepository()
    const useCase = new UpdatePropertyUseCase(repository, createOwnerDirectory())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        id: 'property-1',
        actorRole: 'RENTER',
        title: 'Novo título',
      }),
    ).rejects.toThrow('Só a equipe da imobiliária e o proprietário gerenciam imóveis.')
    expect(repository.update).not.toHaveBeenCalled()
  })

  it('blocks an AGENT updating the property of another broker with an opaque error', async () => {
    const repository = createRepository()
    const useCase = new UpdatePropertyUseCase(repository, createOwnerDirectory())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'outro-agente',
        id: 'property-1',
        actorRole: 'AGENT',
        title: 'Novo título',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
    expect(repository.update).not.toHaveBeenCalled()
  })

  it('lets the agency admin update the property of another broker of the same tenant', async () => {
    const repository = createRepository()
    const useCase = new UpdatePropertyUseCase(repository, createOwnerDirectory())

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'admin-1',
      id: 'property-1',
      actorRole: 'OWNER',
      title: 'Novo título',
    })

    expect(repository.update).toHaveBeenCalled()
  })
})
