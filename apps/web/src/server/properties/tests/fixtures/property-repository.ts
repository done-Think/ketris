import { vi } from 'vitest'
import type { PropertyRepository } from '../../application/ports/property-repository.port'
import type { Property } from '../../types/property'

export const property: Property = {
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

export function createRepository(overrides?: Partial<PropertyRepository>): PropertyRepository {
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
