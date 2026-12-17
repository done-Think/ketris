import { describe, expect, it, vi } from 'vitest'

import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { DeleteOpportunityUseCase } from '../../../application/use-cases/delete-opportunity.use-case'
import { OpportunityNotFoundError } from '../../../domain/errors'
import type { Opportunity } from '../../../domain/opportunity.entity'

const opportunity: Opportunity = {
  id: 'op-1',
  tenantId: 'tenant-1',
  propertyId: 'imovel-1',
  responsibleId: 'agent-1',
  responsibleName: 'Agente Um',
  contactId: null,
  leadName: 'Maria',
  leadEmail: 'maria@exemplo.com',
  leadPhone: null,
  proposedValue: 2500,
  contractTermMonths: null,
  desiredStartDate: null,
  guaranteeType: 'NONE',
  specialConditions: [],
  notes: null,
  status: 'SENT',
  archivedAt: null,
  createdAt: new Date('2026-08-10T00:00:00.000Z'),
  updatedAt: new Date('2026-08-10T00:00:00.000Z'),
}

describe('DeleteOpportunityUseCase', () => {
  it('permanently deletes the opportunity of the actor tenant', async () => {
    const findById = vi.fn().mockResolvedValue(opportunity)
    const del = vi.fn().mockResolvedValue(undefined)
    const repository = { findById, delete: del } as unknown as OpportunityRepository
    const useCase = new DeleteOpportunityUseCase(repository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
    })

    expect(del).toHaveBeenCalledWith('op-1')
  })

  it('throws OpportunityNotFoundError and does not delete when it belongs to another tenant', async () => {
    const findById = vi.fn().mockResolvedValue({ ...opportunity, tenantId: 'tenant-2' })
    const del = vi.fn()
    const repository = { findById, delete: del } as unknown as OpportunityRepository
    const useCase = new DeleteOpportunityUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(del).not.toHaveBeenCalled()
  })

  it('an AGENT not responsible for the opportunity gets an opaque 404 and does not delete', async () => {
    const findById = vi.fn().mockResolvedValue(opportunity)
    const del = vi.fn()
    const repository = { findById, delete: del } as unknown as OpportunityRepository
    const useCase = new DeleteOpportunityUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-2',
        actorRole: 'AGENT',
        opportunityId: 'op-1',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(del).not.toHaveBeenCalled()
  })
})
