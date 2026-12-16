import { describe, expect, it, vi } from 'vitest'

import { createOwnerDirectory } from '../../fixtures/property-owner-directory'
import { createPlanCapacity } from '../../fixtures/property-plan-capacity'
import { createRepository, property } from '../../fixtures/property-repository'
import { CreatePropertyUseCase } from '../../../application/use-cases/create-property.use-case'

describe('CreatePropertyUseCase', () => {
  it('resolves and persists the address coordinates when creating without manual coordinates', async () => {
    const repository = createRepository()
    const geocoder = {
      locate: vi.fn().mockResolvedValue({
        status: 'found',
        coordinates: { latitude: -25.42, longitude: -49.27 },
      }),
    }
    await new CreatePropertyUseCase(
      repository,
      createOwnerDirectory(),
      createPlanCapacity(),
      geocoder,
    ).execute({
      actorTenantId: 'tenant-1',
      actorUserId: 'user-1',
      actorRole: 'AGENT',
      title: property.title,
      purpose: property.purpose,
      type: property.type,
      price: property.values.price,
      address: property.address!,
    })
    expect(geocoder.locate).toHaveBeenCalledWith(property.address)
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        address: expect.objectContaining({ latitude: -25.42, longitude: -49.27 }),
      }),
      'user-1',
    )
  })

  it.each([
    ['unavailable', true],
    ['notFound', false],
  ] as const)(
    'saves the property without coordinates when the geocoder answers %s',
    async (status, locationPending) => {
      const repository = createRepository()
      const geocoder = { locate: vi.fn().mockResolvedValue({ status }) }
      const saved = await new CreatePropertyUseCase(
        repository,
        createOwnerDirectory(),
        createPlanCapacity(),
        geocoder,
      ).execute({
        actorTenantId: 'tenant-1',
        actorUserId: 'user-1',
        actorRole: 'AGENT',
        title: property.title,
        purpose: property.purpose,
        type: property.type,
        price: property.values.price,
        address: { ...property.address!, latitude: null, longitude: null },
      })
      expect(saved.locationPending).toBe(locationPending)
      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          address: expect.objectContaining({ latitude: null, longitude: null }),
        }),
        'user-1',
      )
    },
  )

  it('always creates the property in the tenant and under the responsibility of the authenticated actor', async () => {
    const repository = createRepository()
    const useCase = new CreatePropertyUseCase(
      repository,
      createOwnerDirectory(),
      createPlanCapacity(),
    )

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorUserId: 'user-1',
      actorRole: 'OWNER',
      title: property.title,
      purpose: property.purpose,
      type: property.type,
      price: property.values.price,
    })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        responsibleId: 'user-1',
        title: property.title,
      }),
      'user-1',
    )
  })

  it('blocks a RENTER from creating a property', async () => {
    const repository = createRepository()
    const useCase = new CreatePropertyUseCase(
      repository,
      createOwnerDirectory(),
      createPlanCapacity(),
    )

    expect(() =>
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorUserId: 'user-1',
        actorRole: 'RENTER',
        title: property.title,
        purpose: property.purpose,
        type: property.type,
        price: property.values.price,
      }),
    ).toThrow('Só a equipe da imobiliária e o proprietário gerenciam imóveis.')
    expect(repository.create).not.toHaveBeenCalled()
  })
})
