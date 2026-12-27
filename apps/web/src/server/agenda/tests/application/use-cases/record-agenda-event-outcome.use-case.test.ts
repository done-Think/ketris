import { describe, expect, it, vi } from 'vitest'

import type { AgendaEvent } from '../../../domain/agenda-event.entity'
import type { AgendaEventRepository } from '../../../application/ports/agenda-event-repository.port'
import type { AgendaVisitReviewInvitations } from '../../../application/ports/agenda-visit-review-invitations.port'
import { RecordAgendaEventOutcomeUseCase } from '../../../application/use-cases/record-agenda-event-outcome.use-case'

const now = new Date('2026-11-04T15:00:00.000Z')

const openVisit = {
  id: 'event-1',
  tenantId: 'tenant-1',
  responsibleId: 'agent-1',
  createdById: 'owner-1',
  audience: 'ASSIGNED_AGENT',
  internal: false,
  type: 'VISIT',
  status: 'CONFIRMED',
  propertyId: null,
  start: new Date('2026-11-04T13:30:00.000Z'),
  end: new Date('2026-11-04T14:30:00.000Z'),
} as AgendaEvent

const completedVisit = {
  ...openVisit,
  status: 'COMPLETED',
  participantName: 'Lia Souza',
  participantPhone: '(11) 98888-7777',
  participantEmail: 'lia@mail.com',
  propertyLabel: null,
  freeFormPropertyReference: 'Casa da Rua Azul',
} as AgendaEvent

function createReviewInvitations(): AgendaVisitReviewInvitations {
  return {
    issue: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn().mockResolvedValue(undefined),
    find: vi.fn().mockResolvedValue(null),
  }
}

function createDeps(
  existing: AgendaEvent | null = openVisit,
  reviewInvitations?: AgendaVisitReviewInvitations,
) {
  const agendaEventRepository: AgendaEventRepository = {
    create: vi.fn(),
    list: vi.fn(),
    findByScopeAndId: vi.fn(),
    findByTenantAndId: vi.fn().mockResolvedValue(existing),
    update: vi.fn(),
    reschedule: vi.fn(),
    cancel: vi.fn(),
    recordOutcome: vi.fn().mockResolvedValue(completedVisit),
    hasOverlap: vi.fn(),
  }
  const useCase = new RecordAgendaEventOutcomeUseCase(
    agendaEventRepository,
    undefined,
    () => now,
    reviewInvitations,
  )

  return { agendaEventRepository, useCase }
}

describe('RecordAgendaEventOutcomeUseCase', () => {
  it('records the completed visit with the expected status, the author and the trimmed notes', async () => {
    const { agendaEventRepository, useCase } = createDeps()

    const result = await useCase.execute({
      outcome: 'COMPLETED',
      visitInterest: 'MEDIUM',
      notes: '  Gostou da cozinha.  ',
      actorTenantId: 'tenant-1',
      actorRole: 'AGENT',
      actorUserId: 'agent-1',
      id: 'event-1',
    })

    expect(result).toBe(completedVisit)
    expect(agendaEventRepository.findByTenantAndId).toHaveBeenCalledWith('tenant-1', 'event-1')
    expect(agendaEventRepository.recordOutcome).toHaveBeenCalledWith('tenant-1', 'event-1', {
      outcome: 'COMPLETED',
      expectedStatus: 'CONFIRMED',
      visitInterest: 'MEDIUM',
      notes: 'Gostou da cozinha.',
      actorUserId: 'agent-1',
    })
  })

  it('saves blank notes as null', async () => {
    const { agendaEventRepository, useCase } = createDeps()

    await useCase.execute({
      outcome: 'NO_SHOW',
      notes: '   ',
      actorTenantId: 'tenant-1',
      actorRole: 'AGENT',
      actorUserId: 'agent-1',
      id: 'event-1',
    })

    expect(agendaEventRepository.recordOutcome).toHaveBeenCalledWith(
      'tenant-1',
      'event-1',
      expect.objectContaining({ outcome: 'NO_SHOW', visitInterest: null, notes: null }),
    )
  })

  it('the OWNER corrects a recorded outcome by giving the current status', async () => {
    const { agendaEventRepository, useCase } = createDeps(completedVisit)

    await useCase.execute({
      outcome: 'NO_SHOW',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      actorUserId: 'owner-1',
      id: 'event-1',
    })

    expect(agendaEventRepository.recordOutcome).toHaveBeenCalledWith(
      'tenant-1',
      'event-1',
      expect.objectContaining({ outcome: 'NO_SHOW', expectedStatus: 'COMPLETED' }),
    )
  })

  it('returns 404 for an event of another tenant or that does not exist, without saving', async () => {
    const { agendaEventRepository, useCase } = createDeps(null)

    await expect(
      useCase.execute({
        outcome: 'COMPLETED',
        visitInterest: 'HIGH',
        actorTenantId: 'tenant-2',
        actorRole: 'OWNER',
        actorUserId: 'owner-2',
        id: 'event-1',
      }),
    ).rejects.toMatchObject({ status: 404 })
    expect(agendaEventRepository.recordOutcome).not.toHaveBeenCalled()
  })

  it('the RENTER searches only in linked events and cannot record an outcome', async () => {
    const { agendaEventRepository, useCase } = createDeps()
    vi.mocked(agendaEventRepository.findByScopeAndId).mockResolvedValue({
      ...openVisit,
      createdById: 'renter-1',
    } as AgendaEvent)

    await expect(
      useCase.execute({
        outcome: 'COMPLETED',
        visitInterest: 'HIGH',
        actorTenantId: 'renters',
        actorRole: 'RENTER',
        actorUserId: 'renter-1',
        id: 'event-1',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(agendaEventRepository.findByScopeAndId).toHaveBeenCalledWith(
      { kind: 'linkedUser', userId: 'renter-1' },
      'event-1',
    )
    expect(agendaEventRepository.recordOutcome).not.toHaveBeenCalled()
  })

  it('uses the injected clock to reject an event that has not started yet', async () => {
    const { agendaEventRepository, useCase } = createDeps({
      ...openVisit,
      start: new Date('2026-11-04T16:00:00.000Z'),
    } as AgendaEvent)

    await expect(
      useCase.execute({
        outcome: 'COMPLETED',
        visitInterest: 'HIGH',
        actorTenantId: 'tenant-1',
        actorRole: 'AGENT',
        actorUserId: 'agent-1',
        id: 'event-1',
      }),
    ).rejects.toMatchObject({ code: 'AGENDA_OUTCOME_BEFORE_START' })
    expect(agendaEventRepository.recordOutcome).not.toHaveBeenCalled()
  })

  it('returns 404 when the event disappears between the read and the write', async () => {
    const { agendaEventRepository, useCase } = createDeps()
    vi.mocked(agendaEventRepository.recordOutcome).mockResolvedValue(null)

    await expect(
      useCase.execute({
        outcome: 'COMPLETED',
        visitInterest: 'HIGH',
        actorTenantId: 'tenant-1',
        actorRole: 'AGENT',
        actorUserId: 'agent-1',
        id: 'event-1',
      }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it('issues the review invitation for the client when the visit is completed', async () => {
    const reviewInvitations = createReviewInvitations()
    const { agendaEventRepository, useCase } = createDeps(openVisit, reviewInvitations)

    await useCase.execute({
      outcome: 'COMPLETED',
      visitInterest: 'HIGH',
      participantEmail: 'lia@mail.com',
      actorTenantId: 'tenant-1',
      actorRole: 'AGENT',
      actorUserId: 'agent-1',
      id: 'event-1',
    })

    expect(agendaEventRepository.recordOutcome).toHaveBeenCalledWith(
      'tenant-1',
      'event-1',
      expect.objectContaining({ participantEmail: 'lia@mail.com' }),
    )
    expect(reviewInvitations.issue).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      visitId: 'event-1',
      brokerId: 'agent-1',
      recipientName: 'Lia Souza',
      email: 'lia@mail.com',
      phone: '(11) 98888-7777',
      propertyLabel: 'Casa da Rua Azul',
      visitAt: openVisit.start,
      actorUserId: 'agent-1',
    })
    expect(reviewInvitations.cancel).not.toHaveBeenCalled()
  })

  it('cancels the review invitation when the outcome becomes a no-show', async () => {
    const reviewInvitations = createReviewInvitations()
    const { agendaEventRepository, useCase } = createDeps(completedVisit, reviewInvitations)
    vi.mocked(agendaEventRepository.recordOutcome).mockResolvedValue({
      ...completedVisit,
      status: 'NO_SHOW',
    } as AgendaEvent)

    await useCase.execute({
      outcome: 'NO_SHOW',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      actorUserId: 'owner-1',
      id: 'event-1',
    })

    expect(reviewInvitations.cancel).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      visitId: 'event-1',
      actorUserId: 'owner-1',
    })
    expect(reviewInvitations.issue).not.toHaveBeenCalled()
  })

  it('does not invite anyone for an internal visit', async () => {
    const reviewInvitations = createReviewInvitations()
    const { agendaEventRepository, useCase } = createDeps(openVisit, reviewInvitations)
    vi.mocked(agendaEventRepository.recordOutcome).mockResolvedValue({
      ...completedVisit,
      internal: true,
    } as AgendaEvent)

    await useCase.execute({
      outcome: 'COMPLETED',
      visitInterest: 'LOW',
      actorTenantId: 'tenant-1',
      actorRole: 'AGENT',
      actorUserId: 'agent-1',
      id: 'event-1',
    })

    expect(reviewInvitations.issue).not.toHaveBeenCalled()
    expect(reviewInvitations.cancel).not.toHaveBeenCalled()
  })
})
