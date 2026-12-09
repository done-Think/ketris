import { describe, expect, it, vi } from 'vitest'

import type { PublishedPropertySummary } from '../../../types/property'
import type { PublicPropertyRepository } from '../../../application/ports/public-property-repository.port'
import { SearchPropertiesUseCase } from '../../../application/use-cases/search-properties.use-case'
import { ResolvePublishedPropertyLocationsUseCase } from '../../../application/use-cases/resolve-published-property-locations.use-case'

const summary: PublishedPropertySummary = {
  id: 'imovel-1',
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
}

function createDeps(search?: PublicPropertyRepository['search']) {
  const propertyRepository: PublicPropertyRepository = {
    search: search ?? vi.fn().mockResolvedValue({ items: [summary], totalCount: 1 }),
    findPublishedById: vi.fn(),
  }

  return { propertyRepository }
}

describe('SearchPropertiesUseCase', () => {
  it('answers at once with the pending flag and geocodes missing coordinates only after the response', async () => {
    const search = vi.fn().mockResolvedValue({
      items: [{ ...summary, latitude: null, longitude: null }],
      totalCount: 1,
    })
    const deps = createDeps(search)
    const locate = vi.fn().mockResolvedValue({
      status: 'found',
      coordinates: { latitude: summary.latitude, longitude: summary.longitude },
    })
    const locations = new ResolvePublishedPropertyLocationsUseCase(
      {
        findCandidates: vi
          .fn()
          .mockResolvedValue([{ propertyId: summary.id, address: {}, updatedAt: new Date() }]),
        saveResult: vi.fn().mockResolvedValue(true),
      },
      { locate },
    )
    const deferred: Array<() => Promise<unknown>> = []
    const result = await new SearchPropertiesUseCase(deps.propertyRepository, locations).execute(
      { page: 1, pageSize: 12, latitude: -25.4, longitude: -49.2 },
      (task) => deferred.push(task),
    )
    expect(result.mapLocationsPending).toBe(true)
    expect(search).toHaveBeenCalledTimes(1)
    expect(locate).not.toHaveBeenCalled()
    expect(deferred).toHaveLength(1)
    await deferred[0]!()
    expect(locate).toHaveBeenCalledTimes(1)
  })
  it('does not flag or schedule anything when every result already has coordinates', async () => {
    const deps = createDeps()
    const findCandidates = vi.fn().mockResolvedValue([])
    const locations = new ResolvePublishedPropertyLocationsUseCase(
      { findCandidates, saveResult: vi.fn() },
      { locate: vi.fn() },
    )
    const defer = vi.fn()
    const result = await new SearchPropertiesUseCase(deps.propertyRepository, locations).execute(
      { page: 1, pageSize: 12 },
      defer,
    )
    expect(result).not.toHaveProperty('mapLocationsPending')
    expect(findCandidates).not.toHaveBeenCalled()
    expect(defer).not.toHaveBeenCalled()
  })
  it('separa filtros e página ao consultar o repositório e devolve a página pedida', async () => {
    const search = vi.fn().mockResolvedValue({ items: [summary], totalCount: 31 })
    const deps = createDeps(search)
    const useCase = new SearchPropertiesUseCase(deps.propertyRepository)

    const result = await useCase.execute({
      purpose: 'RENT',
      city: 'Curitiba',
      maxPrice: 3000,
      page: 3,
      pageSize: 12,
    })

    expect(search).toHaveBeenCalledWith(
      { purpose: 'RENT', city: 'Curitiba', maxPrice: 3000 },
      { page: 3, pageSize: 12 },
    )
    expect(result).toEqual({ items: [summary], totalCount: 31, page: 3, pageSize: 12 })
  })

  it('retorna página vazia quando o repositório não encontra imóveis', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue({ items: [], totalCount: 0 }))
    const useCase = new SearchPropertiesUseCase(deps.propertyRepository)

    const result = await useCase.execute({ page: 1, pageSize: 12 })

    expect(result).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 12 })
  })
})
