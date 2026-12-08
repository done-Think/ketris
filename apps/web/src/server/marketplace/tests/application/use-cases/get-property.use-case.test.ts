import { describe, expect, it, vi } from 'vitest'

import { PropertyNotFoundError } from '../../../domain/errors'
import type { PublishedPropertyDetail } from '../../../types/property'
import type { PublicPropertyRepository } from '../../../application/ports/public-property-repository.port'
import { GetPropertyUseCase } from '../../../application/use-cases/get-property.use-case'

const detail: PublishedPropertyDetail = {
  id: 'imovel-1',
  tenantId: 'tenant-1',
  title: 'Apartamento no centro',
  purpose: 'RENT',
  propertyType: 'APARTMENT',
  price: 2500,
  condoFee: 400,
  propertyTax: 100,
  bedrooms: 2,
  bathrooms: 1,
  parkingSpots: 1,
  area: 60,
  city: 'Curitiba',
  neighborhood: 'Centro',
  latitude: -25.4284,
  longitude: -49.2733,
  brokerName: 'Marina Costa',
  brokerAvatarUrl: null,
  coverUrl: 'https://cdn.ketris.dev/imovel-1/capa.jpg',
  publishedAt: new Date('2026-08-01T00:00:00.000Z'),
  description: 'Ótima localização',
  address: {
    street: 'Rua XV',
    number: '100',
    complement: null,
    neighborhood: 'Centro',
    city: 'Curitiba',
    state: 'PR',
    zipCode: '80000-000',
    latitude: null,
    longitude: null,
  },
  media: [
    { id: 'midia-1', url: 'https://cdn.ketris.dev/imovel-1/capa.jpg', type: 'photo', order: 0 },
  ],
}

function createDeps(findPublishedById?: PublicPropertyRepository['findPublishedById']) {
  const propertyRepository: PublicPropertyRepository = {
    search: vi.fn(),
    findPublishedById: findPublishedById ?? vi.fn().mockResolvedValue(detail),
  }

  return { propertyRepository }
}

describe('GetPropertyUseCase', () => {
  it('exposes saved negotiation choices and legacy terms without tenant data', async () => {
    const deps = createDeps(
      vi.fn().mockResolvedValue({
        ...detail,
        negotiationConditions: ['REQUIRES_DEPOSIT'],
        negotiationTerms: 'Condição anterior',
      }),
    )
    const result = await new GetPropertyUseCase(deps.propertyRepository).execute({
      propertyId: detail.id,
    })
    expect(result).toMatchObject({
      negotiationConditions: ['REQUIRES_DEPOSIT'],
      negotiationTerms: 'Condição anterior',
    })
    expect(result).not.toHaveProperty('tenantId')
  })
  it('preserves the rental amount when exposing a dual-purpose listing', async () => {
    const deps = createDeps(
      vi.fn().mockResolvedValue({ ...detail, purpose: 'BOTH', price: 900000, rentalPrice: 2500 }),
    )
    const result = await new GetPropertyUseCase(deps.propertyRepository).execute({
      propertyId: detail.id,
    })
    expect(result).toMatchObject({ purpose: 'BOTH', price: 900000, rentalPrice: 2500 })
    expect(result).not.toHaveProperty('tenantId')
  })

  it('resolves the address for an existing published property without coordinates', async () => {
    const deps = createDeps(
      vi.fn().mockResolvedValue({ ...detail, latitude: null, longitude: null }),
    )
    const geocoder = {
      locate: vi.fn().mockResolvedValue({
        status: 'found',
        coordinates: { latitude: -25.42, longitude: -49.27 },
      }),
    }
    const result = await new GetPropertyUseCase(deps.propertyRepository, geocoder).execute({
      propertyId: detail.id,
    })
    expect(geocoder.locate).toHaveBeenCalledWith(detail.address)
    expect(result).toMatchObject({
      latitude: -25.42,
      longitude: -49.27,
      address: { latitude: -25.42, longitude: -49.27 },
    })
    expect(result).not.toHaveProperty('tenantId')
  })

  it('retorna o detalhe público do imóvel sem expor o tenantId', async () => {
    const deps = createDeps()
    const useCase = new GetPropertyUseCase(deps.propertyRepository)

    const result = await useCase.execute({ propertyId: 'imovel-1' })

    expect(result.id).toBe('imovel-1')
    expect(result).not.toHaveProperty('tenantId')
    expect(result.media).toHaveLength(1)
  })

  it('lança PropertyNotFoundError quando o imóvel não existe ou não está publicado', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue(null))
    const useCase = new GetPropertyUseCase(deps.propertyRepository)

    await expect(useCase.execute({ propertyId: 'inexistente' })).rejects.toThrow(
      PropertyNotFoundError,
    )
  })
})
