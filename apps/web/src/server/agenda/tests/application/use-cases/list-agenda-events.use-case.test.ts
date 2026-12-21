import { describe, expect, it, vi } from 'vitest'

import type { AgendaEvent } from '../../../domain/agenda-event.entity'
import type { AgendaEventRepository } from '../../../application/ports/agenda-event-repository.port'
import { ListAgendaEventsUseCase } from '../../../application/use-cases/list-agenda-events.use-case'

const events: AgendaEvent[] = []
const from = new Date('2026-10-01T00:00:00.000Z')
const to = new Date('2026-10-08T00:00:00.000Z')

function createDeps() {
  const agendaEventRepository: AgendaEventRepository = {
    create: vi.fn(),
    list: vi.fn().mockResolvedValue(events),
    findByScopeAndId: vi.fn(),
    findByTenantAndId: vi.fn(),
    update: vi.fn(),
    reschedule: vi.fn(),
    cancel: vi.fn(),
    recordOutcome: vi.fn(),
    hasOverlap: vi.fn(),
  }

  return { agendaEventRepository }
}

describe('ListAgendaEventsUseCase', () => {
  it('passes the tenant scope, period and responsibleId to the repository', async () => {
    const deps = createDeps()
    const useCase = new ListAgendaEventsUseCase(deps.agendaEventRepository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorUserId: 'agent-1',
      actorRole: 'AGENT',
      from,
      to,
      responsibleId: 'agent-1',
    })

    expect(deps.agendaEventRepository.list).toHaveBeenCalledWith({
      scope: { kind: 'agent', tenantId: 'tenant-1', userId: 'agent-1' },
      from,
      to,
      responsibleId: 'agent-1',
    })
  })

  it.each(['OWNER', 'AGENT', 'PROPERTY_OWNER'] as const)(
    'passes the read scope of the %s role',
    async (role) => {
      const deps = createDeps()
      const useCase = new ListAgendaEventsUseCase(deps.agendaEventRepository)

      const result = await useCase.execute({
        actorTenantId: 'tenant-1',
        actorUserId: 'user-1',
        actorRole: role,
        from,
        to,
      })

      expect(result).toBe(events)
      expect(deps.agendaEventRepository.list).toHaveBeenCalledWith(
        expect.objectContaining({
          scope:
            role === 'OWNER'
              ? { kind: 'tenant', tenantId: 'tenant-1' }
              : {
                  kind: role === 'AGENT' ? 'agent' : 'owner',
                  tenantId: 'tenant-1',
                  userId: 'user-1',
                },
        }),
      )
    },
  )

  it('lists for a RENTER only by the link to their own user, combined with the filters', async () => {
    const deps = createDeps()
    const useCase = new ListAgendaEventsUseCase(deps.agendaEventRepository)

    const result = await useCase.execute({
      actorTenantId: 'renters-tenant',
      actorUserId: 'renter-1',
      actorRole: 'RENTER',
      from,
      to,
      responsibleId: 'agent-1',
    })

    expect(result).toBe(events)
    expect(deps.agendaEventRepository.list).toHaveBeenCalledWith({
      scope: { kind: 'linkedUser', userId: 'renter-1' },
      from,
      to,
      responsibleId: 'agent-1',
    })
  })
})

describe('ListAgendaEventsUseCase · property of another broker', () => {
  it('shows the property of the event assigned to the broker, without access to the property record', async () => {
    const deps = createDeps()
    const assignedEvent = { id: 'event-1', propertyId: 'property-1' } as AgendaEvent
    vi.mocked(deps.agendaEventRepository.list).mockResolvedValue([assignedEvent])
    const propertyCatalog = {
      list: vi.fn(),
      summaries: vi
        .fn()
        .mockResolvedValue([
          { id: 'property-1', label: 'Cobertura - Sossego, Piranguinho', accessible: false },
        ]),
    }
    const useCase = new ListAgendaEventsUseCase(deps.agendaEventRepository, propertyCatalog)

    const [event] = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorUserId: 'agent-1',
      actorRole: 'AGENT',
      from,
      to,
    })

    expect(event).toMatchObject({
      propertyLabel: 'Cobertura - Sossego, Piranguinho',
      propertyAccessible: false,
    })
    expect(propertyCatalog.summaries).toHaveBeenCalledWith(
      expect.objectContaining({ actorRole: 'AGENT', actorUserId: 'agent-1' }),
      ['property-1'],
    )
  })
})
