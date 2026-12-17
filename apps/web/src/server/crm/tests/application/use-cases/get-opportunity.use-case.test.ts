import { describe, expect, it, vi } from 'vitest'

import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { GetOpportunityUseCase } from '../../../application/use-cases/get-opportunity.use-case'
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

function createUseCase(responsibleId = 'agent-1') {
  const repository = {
    findById: vi.fn().mockResolvedValue({ ...opportunity, responsibleId }),
  } as unknown as OpportunityRepository

  return { repository, useCase: new GetOpportunityUseCase(repository) }
}

describe('GetOpportunityUseCase', () => {
  it('returns the opportunity when it belongs to the actor tenant (OWNER)', async () => {
    const { useCase } = createUseCase()

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
    })

    expect(result).toEqual(opportunity)
  })

  it('the OWNER has no restriction', async () => {
    const { useCase } = createUseCase('outro-agente')

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
    })

    expect(result).toMatchObject({ id: 'op-1', responsibleId: 'outro-agente' })
  })

  it('throws OpportunityNotFoundError when the opportunity does not exist', async () => {
    const repository = {
      findById: vi.fn().mockResolvedValue(null),
    } as unknown as OpportunityRepository
    const useCase = new GetOpportunityUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'OWNER',
        opportunityId: 'inexistente',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
  })

  it('throws OpportunityNotFoundError (opaque) when the opportunity belongs to another tenant', async () => {
    const repository = {
      findById: vi.fn().mockResolvedValue({ ...opportunity, tenantId: 'tenant-2' }),
    } as unknown as OpportunityRepository
    const useCase = new GetOpportunityUseCase(repository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
  })

  it('the AGENT responsible for the opportunity can see it', async () => {
    const { useCase } = createUseCase()

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'agent-1',
      actorRole: 'AGENT',
      opportunityId: 'op-1',
    })

    expect(result).toEqual(opportunity)
  })

  it('an AGENT not responsible for the opportunity gets an opaque 404', async () => {
    const { useCase } = createUseCase('outro-agente')

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-1',
        actorRole: 'AGENT',
        opportunityId: 'op-1',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
  })
})
