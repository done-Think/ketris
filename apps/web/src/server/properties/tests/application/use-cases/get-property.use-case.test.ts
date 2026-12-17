import { describe, expect, it, vi } from 'vitest'

import { createRepository, property } from '../../fixtures/property-repository'
import { PropertyNotFoundError } from '../../../domain/errors'
import { GetPropertyUseCase } from '../../../application/use-cases/get-property.use-case'

describe('GetPropertyUseCase', () => {
  it('uses the renter identity when reading a linked property', async () => {
    const repository = createRepository()
    await expect(
      new GetPropertyUseCase(repository).execute({
        actorTenantId: 'tenant-1',
        actorId: 'renter-1',
        actorRole: 'RENTER',
        id: 'property-1',
      }),
    ).resolves.toEqual(property)
    expect(repository.findByTenantAndId).toHaveBeenCalledWith(
      'tenant-1',
      'property-1',
      'renter-1',
      undefined,
      undefined,
    )
  })

  it('returns an opaque error when no renter property link is found', async () => {
    const repository = createRepository({ findByTenantAndId: vi.fn().mockResolvedValue(null) })
    await expect(
      new GetPropertyUseCase(repository).execute({
        actorTenantId: 'tenant-1',
        actorId: 'renter-1',
        actorRole: 'RENTER',
        id: 'foreign',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
  })
  it('returns the property to the responsible AGENT', async () => {
    const repository = createRepository()
    const useCase = new GetPropertyUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'AGENT',
        id: 'property-1',
      }),
    ).resolves.toEqual(property)
  })

  it('returns the property to the tenant OWNER even when not responsible', async () => {
    const repository = createRepository()
    const useCase = new GetPropertyUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'admin-1',
        actorRole: 'OWNER',
        id: 'property-1',
      }),
    ).resolves.toEqual(property)
  })

  it('blocks a non-responsible AGENT with an opaque error', async () => {
    const repository = createRepository()
    const useCase = new GetPropertyUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'outro-agente',
        actorRole: 'AGENT',
        id: 'property-1',
      }),
    ).rejects.toThrow(PropertyNotFoundError)
  })
})
