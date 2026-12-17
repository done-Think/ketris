import { describe, expect, it, vi } from 'vitest'

import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { ListOpportunitiesUseCase } from '../../../application/use-cases/list-opportunities.use-case'

describe('ListOpportunitiesUseCase', () => {
  it('delegates to the repository scoped by the actor tenant, passing the filters (OWNER without restriction)', async () => {
    const findManyByTenant = vi.fn().mockResolvedValue([])
    const repository = { findManyByTenant } as unknown as OpportunityRepository
    const useCase = new ListOpportunitiesUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      filters: { status: 'SENT', includeArchived: true },
    })

    expect(findManyByTenant).toHaveBeenCalledWith('tenant-1', {
      status: 'SENT',
      includeArchived: true,
    })
  })

  it('the OWNER also has no restriction', async () => {
    const findManyByTenant = vi.fn().mockResolvedValue([])
    const repository = { findManyByTenant } as unknown as OpportunityRepository
    const useCase = new ListOpportunitiesUseCase(repository)

    await useCase.execute({ actorTenantId: 'tenant-1', actorId: 'user-1', actorRole: 'OWNER' })

    expect(findManyByTenant).toHaveBeenCalledWith('tenant-1', {})
  })

  it('an AGENT gets the list scoped by their own id, through responsibleId', async () => {
    const findManyByTenant = vi.fn().mockResolvedValue([])
    const repository = { findManyByTenant } as unknown as OpportunityRepository
    const useCase = new ListOpportunitiesUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'agent-1',
      actorRole: 'AGENT',
      filters: { status: 'SENT' },
    })

    expect(findManyByTenant).toHaveBeenCalledWith('tenant-1', {
      status: 'SENT',
      responsibleId: 'agent-1',
    })
  })
})
