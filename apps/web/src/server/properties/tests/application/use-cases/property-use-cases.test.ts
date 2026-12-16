import { createOwnerDirectory } from '../../fixtures/property-owner-directory'
import { createPlanCapacity } from '../../fixtures/property-plan-capacity'
import { describe, expect, it, vi } from 'vitest'

import {
  PropertyNotFoundError,
  PropertyPublishStatusNotAllowedError,
  PropertyPublishValidationError,
  PropertyPublicationForbiddenError,
} from '../../../domain/errors'
import type { Property } from '../../../types/property'
import type { PropertyRepository } from '../../../application/ports/property-repository.port'
import { CreatePropertyUseCase } from '../../../application/use-cases/create-property.use-case'
import { DeletePropertyUseCase } from '../../../application/use-cases/delete-property.use-case'
import { GetPropertyUseCase } from '../../../application/use-cases/get-property.use-case'
import { ListPropertiesUseCase } from '../../../application/use-cases/list-properties.use-case'
import { PublishPropertyUseCase } from '../../../application/use-cases/publish-property.use-case'
import { UnpublishPropertyUseCase } from '../../../application/use-cases/unpublish-property.use-case'
import { UpdatePropertyUseCase } from '../../../application/use-cases/update-property.use-case'

const property: Property = {
  id: 'property-1',
  tenantId: 'tenant-1',
  responsibleId: 'user-1',
  responsibleName: 'Corretor responsável',
  activeContractId: null,
  ownerId: null,
  listing: {
    amenities: [],
    negotiationTerms: null,
    publishAfterReview: false,
    allowWhatsappContact: false,
    featured: false,
  },
  title: 'Apartamento no centro',
  description: 'Imóvel pronto para locação',
  purpose: 'RENT',
  type: 'APARTMENT',
  status: 'DRAFT',
  publishedAt: null,
  createdAt: new Date('2026-08-01T00:00:00.000Z'),
  updatedAt: new Date('2026-08-01T00:00:00.000Z'),
  address: {
    street: 'Rua XV de Novembro',
    number: '100',
    complement: null,
    neighborhood: 'Centro',
    city: 'Curitiba',
    state: 'PR',
    zipCode: '80020000',
    latitude: null,
    longitude: null,
  },
  media: [
    {
      id: 'media-1',
      url: 'https://cdn.ketris.dev/property-1/photo.jpg',
      type: 'photo',
      position: 0,
      createdAt: new Date('2026-08-01T00:00:00.000Z'),
    },
  ],
  values: {
    price: 2500,
    rentalPrice: null,
    condoFee: 400,
    propertyTax: 100,
  },
  characteristics: {
    bedrooms: 2,
    bathrooms: 1,
    parkingSpots: 1,
    areaSqm: 60,
  },
}

function createRepository(overrides?: Partial<PropertyRepository>): PropertyRepository {
  return {
    create: vi.fn().mockResolvedValue(property),
    listPage: vi.fn().mockResolvedValue({
      properties: [property],
      pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
      counts: { DRAFT: 1, PUBLISHED: 0, RENTED: 0, SOLD: 0, INACTIVE: 0 },
    }),
    findByTenantAndId: vi.fn().mockResolvedValue(property),
    update: vi.fn().mockResolvedValue(property),
    setStatus: vi.fn().mockResolvedValue(property),
    findRenterContractProperty: vi.fn(),
    ...overrides,
  }
}

describe('properties use cases', () => {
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

  describe('ListPropertiesUseCase', () => {
    it('lists the tenant properties without filtering by responsible broker when the actor is OWNER', async () => {
      const repository = createRepository()
      const useCase = new ListPropertiesUseCase(repository)

      await useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'admin-1',
        actorRole: 'OWNER',
        status: 'DRAFT',
        purpose: 'RENT',
      })

      expect(repository.listPage).toHaveBeenCalledWith({
        tenantId: 'tenant-1',
        page: 1,
        pageSize: 25,
        search: undefined,
        sortBy: 'updatedAt',
        sortOrder: 'desc',
        status: 'DRAFT',
        purpose: 'RENT',
        responsibleId: undefined,
        landlordId: expect.any(String),
      })
    })

    it('filters by responsible broker when the actor is AGENT', async () => {
      const repository = createRepository()
      const useCase = new ListPropertiesUseCase(repository)

      await useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'AGENT',
      })

      expect(repository.listPage).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', responsibleId: 'user-1' }),
      )
    })

    it('scopes renter lists to the authenticated user', async () => {
      const repository = createRepository()
      const useCase = new ListPropertiesUseCase(repository)

      await expect(
        useCase.execute({ actorTenantId: 'tenant-1', actorId: 'renter-1', actorRole: 'RENTER' }),
      ).resolves.toMatchObject({ properties: [property] })
      expect(repository.listPage).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', renterId: 'renter-1' }),
      )
    })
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

  it('publishes a complete property', async () => {
    const publishedAt = new Date('2026-08-02T00:00:00.000Z')
    const repository = createRepository()
    const useCase = new PublishPropertyUseCase(repository, createPlanCapacity())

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
    const useCase = new PublishPropertyUseCase(repository, createPlanCapacity())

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
        new PublishPropertyUseCase(repository, createPlanCapacity()).execute({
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

    await new PublishPropertyUseCase(repository, createPlanCapacity()).execute({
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
    const useCase = new PublishPropertyUseCase(repository, createPlanCapacity())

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
    const useCase = new PublishPropertyUseCase(repository, createPlanCapacity())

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
})
