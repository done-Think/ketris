import { describe, expect, it, vi } from 'vitest'

import type { ActivityRepository } from '../../../application/ports/activity-repository.port'
import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { AddOpportunityNoteUseCase } from '../../../application/use-cases/add-opportunity-note.use-case'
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

describe('AddOpportunityNoteUseCase', () => {
  it('creates a NOTE activity by default, with the text trimmed', async () => {
    const findById = vi.fn().mockResolvedValue(opportunity)
    const create = vi.fn().mockResolvedValue({})
    const opportunityRepository = { findById } as unknown as OpportunityRepository
    const activityRepository = { create } as unknown as ActivityRepository
    const useCase = new AddOpportunityNoteUseCase(opportunityRepository, activityRepository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      actorId: 'user-1',
      actorName: 'Ana',
      opportunityId: 'op-1',
      description: '  Ligou para confirmar a visita.  ',
    })

    expect(create).toHaveBeenCalledWith({
      opportunityId: 'op-1',
      type: 'NOTE',
      description: 'Ligou para confirmar a visita.',
      authorId: 'user-1',
      authorName: 'Ana',
      previousStatus: null,
      newStatus: null,
    })
  })

  it('accepts the CONTACT_MADE type explicitly', async () => {
    const findById = vi.fn().mockResolvedValue(opportunity)
    const create = vi.fn().mockResolvedValue({})
    const opportunityRepository = { findById } as unknown as OpportunityRepository
    const activityRepository = { create } as unknown as ActivityRepository
    const useCase = new AddOpportunityNoteUseCase(opportunityRepository, activityRepository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      description: 'Falou com o interessado por telefone.',
      type: 'CONTACT_MADE',
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: 'CONTACT_MADE' }))
  })

  it('throws OpportunityNotFoundError and does not create a note when it belongs to another tenant', async () => {
    const findById = vi.fn().mockResolvedValue({ ...opportunity, tenantId: 'tenant-2' })
    const create = vi.fn()
    const opportunityRepository = { findById } as unknown as OpportunityRepository
    const activityRepository = { create } as unknown as ActivityRepository
    const useCase = new AddOpportunityNoteUseCase(opportunityRepository, activityRepository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
        description: 'x',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(create).not.toHaveBeenCalled()
  })

  it('an AGENT not responsible for the opportunity gets an opaque 404 and does not create a note', async () => {
    const findById = vi.fn().mockResolvedValue(opportunity)
    const create = vi.fn()
    const opportunityRepository = { findById } as unknown as OpportunityRepository
    const activityRepository = { create } as unknown as ActivityRepository
    const useCase = new AddOpportunityNoteUseCase(opportunityRepository, activityRepository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-2',
        actorRole: 'AGENT',
        opportunityId: 'op-1',
        description: 'x',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(create).not.toHaveBeenCalled()
  })
})
