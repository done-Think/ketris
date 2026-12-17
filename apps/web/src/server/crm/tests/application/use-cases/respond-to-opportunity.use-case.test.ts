import { describe, expect, it, vi } from 'vitest'

import type { ActivityRepository } from '../../../application/ports/activity-repository.port'
import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { RespondToOpportunityUseCase } from '../../../application/use-cases/respond-to-opportunity.use-case'
import {
  InvalidStatusTransitionError,
  OpportunityNotAnswerableError,
  OpportunityNotFoundError,
} from '../../../domain/errors'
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

function createDeps(overrides?: {
  status?: Opportunity['status']
  findById?: OpportunityRepository['findById']
  update?: OpportunityRepository['update']
}) {
  const current = { ...opportunity, status: overrides?.status ?? opportunity.status }

  const opportunityRepository = {
    findById: overrides?.findById ?? vi.fn().mockResolvedValue(current),
    update:
      overrides?.update ??
      vi.fn().mockImplementation((_id, changes) => ({ ...current, ...changes })),
  } as unknown as OpportunityRepository

  const activityRepository = {
    create: vi
      .fn()
      .mockImplementation((activity) => ({ id: 'act-1', createdAt: new Date(), ...activity })),
  } as unknown as ActivityRepository

  return { opportunityRepository, activityRepository, current }
}

describe('RespondToOpportunityUseCase', () => {
  it('accepts the proposal: moves to ACCEPTED and records the activity', async () => {
    const deps = createDeps()
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      actorId: 'user-1',
      actorName: 'Ana',
      opportunityId: 'op-1',
      action: 'ACCEPT',
    })

    expect(result.opportunity.status).toBe('ACCEPTED')
    expect(deps.activityRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        opportunityId: 'op-1',
        type: 'PROPOSAL_ANSWERED',
        description: '',
        systemAction: 'ACCEPT',
        previousStatus: 'SENT',
        newStatus: 'ACCEPTED',
        authorId: 'user-1',
        authorName: 'Ana',
      }),
    )
    expect(result.activity.newStatus).toBe('ACCEPTED')
  })

  it('rejects the proposal with a custom message as the activity description', async () => {
    const deps = createDeps()
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      action: 'REJECT',
      message: 'Valor abaixo do mínimo aceito pelo proprietário.',
    })

    expect(result.opportunity.status).toBe('REJECTED')
    expect(deps.activityRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Valor abaixo do mínimo aceito pelo proprietário.',
        newStatus: 'REJECTED',
      }),
    )
  })

  it('ignores a blank message and uses the default description', async () => {
    const deps = createDeps()
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      action: 'REQUEST_INFORMATION',
      message: '   ',
    })

    expect(deps.activityRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ description: '', systemAction: 'REQUEST_INFORMATION' }),
    )
  })

  it('requesting information moves to IN_NEGOTIATION', async () => {
    const deps = createDeps()
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      action: 'REQUEST_INFORMATION',
    })

    expect(result.opportunity.status).toBe('IN_NEGOTIATION')
  })

  it('throws OpportunityNotFoundError when the opportunity belongs to another tenant', async () => {
    const deps = createDeps({
      findById: vi.fn().mockResolvedValue({ ...opportunity, tenantId: 'tenant-2' }),
    })
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
        action: 'ACCEPT',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(deps.activityRepository.create).not.toHaveBeenCalled()
  })

  it('throws OpportunityNotAnswerableError for a draft — it was not sent yet', async () => {
    const deps = createDeps({ status: 'DRAFT' })
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
        action: 'ACCEPT',
      }),
    ).rejects.toThrow(OpportunityNotAnswerableError)
    expect(deps.activityRepository.create).not.toHaveBeenCalled()
  })

  it('throws OpportunityNotAnswerableError for an opportunity that was already accepted', async () => {
    const deps = createDeps({ status: 'ACCEPTED' })
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        opportunityId: 'op-1',
        action: 'REJECT',
      }),
    ).rejects.toThrow(OpportunityNotAnswerableError)
  })

  it('allows answering a rejected opportunity again (resume the negotiation)', async () => {
    const deps = createDeps({ status: 'REJECTED' })
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      action: 'REQUEST_INFORMATION',
    })

    expect(result.opportunity.status).toBe('IN_NEGOTIATION')
  })

  it.each(['ACCEPT', 'REJECT'] as const)(
    'throws InvalidStatusTransitionError when answering %s on a rejected opportunity, without saving anything',
    async (action) => {
      const deps = createDeps({ status: 'REJECTED' })
      const useCase = new RespondToOpportunityUseCase(
        deps.opportunityRepository,
        deps.activityRepository,
      )

      await expect(
        useCase.execute({
          actorTenantId: 'tenant-1',
          actorRole: 'OWNER',
          opportunityId: 'op-1',
          action,
        }),
      ).rejects.toThrow(InvalidStatusTransitionError)
      expect(deps.opportunityRepository.update).not.toHaveBeenCalled()
      expect(deps.activityRepository.create).not.toHaveBeenCalled()
    },
  )

  it('requesting information during a negotiation keeps IN_NEGOTIATION and records the answer', async () => {
    const deps = createDeps({ status: 'IN_NEGOTIATION' })
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      opportunityId: 'op-1',
      action: 'REQUEST_INFORMATION',
    })

    expect(result.opportunity.status).toBe('IN_NEGOTIATION')
    expect(deps.activityRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ previousStatus: 'IN_NEGOTIATION', newStatus: 'IN_NEGOTIATION' }),
    )
  })

  it('an AGENT not responsible for the opportunity gets an opaque 404 and does not answer', async () => {
    const deps = createDeps({})
    const useCase = new RespondToOpportunityUseCase(
      deps.opportunityRepository,
      deps.activityRepository,
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-2',
        actorRole: 'AGENT',
        opportunityId: 'op-1',
        action: 'ACCEPT',
      }),
    ).rejects.toThrow(OpportunityNotFoundError)
    expect(deps.activityRepository.create).not.toHaveBeenCalled()
  })
})
