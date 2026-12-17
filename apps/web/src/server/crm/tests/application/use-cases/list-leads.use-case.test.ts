import { describe, expect, it, vi } from 'vitest'

import type { LeadRepository } from '../../../application/ports/lead-repository.port'
import { ListLeadsUseCase } from '../../../application/use-cases/list-leads.use-case'

describe('ListLeadsUseCase', () => {
  it('does not filter by responsibleId when the actor is the OWNER', async () => {
    const findManyByTenant = vi.fn().mockResolvedValue([])
    const repository = { findManyByTenant } as unknown as LeadRepository
    const useCase = new ListLeadsUseCase(repository)

    await useCase.execute({ actorTenantId: 'tenant-1', actorId: 'admin-1', actorRole: 'OWNER' })

    expect(findManyByTenant).toHaveBeenCalledWith('tenant-1', { responsibleId: undefined })
  })

  it('filters by responsibleId when the actor is an AGENT', async () => {
    const findManyByTenant = vi.fn().mockResolvedValue([])
    const repository = { findManyByTenant } as unknown as LeadRepository
    const useCase = new ListLeadsUseCase(repository)

    await useCase.execute({ actorTenantId: 'tenant-1', actorId: 'agent-1', actorRole: 'AGENT' })

    expect(findManyByTenant).toHaveBeenCalledWith('tenant-1', { responsibleId: 'agent-1' })
  })
})
