import { describe, expect, it } from 'vitest'

import { createRepository, property } from '../../fixtures/property-repository'
import { ListPropertiesUseCase } from '../../../application/use-cases/list-properties.use-case'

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
