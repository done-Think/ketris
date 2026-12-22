import { describe, expect, it, vi } from 'vitest'

import { AgendaEventNotFoundError } from '../../../domain/errors'
import type { AgendaEvent } from '../../../domain/agenda-event.entity'
import type { AgendaEventRepository } from '../../../application/ports/agenda-event-repository.port'
import { GetAgendaEventUseCase } from '../../../application/use-cases/get-agenda-event.use-case'

const event = { id: 'event-1', tenantId: 'tenant-1' } as AgendaEvent

function createDeps(overrides?: { findByScopeAndId?: AgendaEventRepository['findByScopeAndId'] }) {
  const agendaEventRepository: AgendaEventRepository = {
    create: vi.fn(),
    list: vi.fn(),
    findByScopeAndId: overrides?.findByScopeAndId ?? vi.fn().mockResolvedValue(event),
    findByTenantAndId: vi.fn(),
    update: vi.fn(),
    reschedule: vi.fn(),
    cancel: vi.fn(),
    recordOutcome: vi.fn(),
    hasOverlap: vi.fn(),
  }

  return { agendaEventRepository }
}

describe('GetAgendaEventUseCase', () => {
  it('reads by the tenant scope when the actor is a team member', async () => {
    const deps = createDeps()
    const useCase = new GetAgendaEventUseCase(deps.agendaEventRepository)

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorUserId: 'agent-1',
      actorRole: 'AGENT',
      id: 'event-1',
    })

    expect(result).toBe(event)
    expect(deps.agendaEventRepository.findByScopeAndId).toHaveBeenCalledWith(
      { kind: 'agent', tenantId: 'tenant-1', userId: 'agent-1' },
      'event-1',
    )
  })

  it('reads by the link to the actor user when the actor is a RENTER', async () => {
    const deps = createDeps()
    const useCase = new GetAgendaEventUseCase(deps.agendaEventRepository)

    const result = await useCase.execute({
      actorTenantId: 'renters-tenant',
      actorUserId: 'renter-1',
      actorRole: 'RENTER',
      id: 'event-1',
    })

    expect(result).toBe(event)
    expect(deps.agendaEventRepository.findByScopeAndId).toHaveBeenCalledWith(
      { kind: 'linkedUser', userId: 'renter-1' },
      'event-1',
    )
  })

  it.each([
    {
      actorRole: 'AGENT' as const,
      reason: 'an event that does not exist or belongs to another tenant',
    },
    { actorRole: 'RENTER' as const, reason: 'an event not linked to the renter' },
  ])('throws AgendaEventNotFoundError (404) for $actorRole: $reason', async ({ actorRole }) => {
    const deps = createDeps({ findByScopeAndId: vi.fn().mockResolvedValue(null) })
    const useCase = new GetAgendaEventUseCase(deps.agendaEventRepository)

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorUserId: 'user-1',
        actorRole,
        id: 'event-x',
      }),
    ).rejects.toThrow(AgendaEventNotFoundError)
  })
})
