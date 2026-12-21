import { describe, expect, it } from 'vitest'

import type { AgendaEvent } from '../../domain/agenda-event.entity'
import {
  assertAgendaEventOpen,
  assertAgendaOutcomeAllowed,
  assertCanRecordAgendaOutcome,
} from '../../domain/agenda-outcome-rules'

const now = new Date('2026-11-04T15:00:00.000Z')

const event = (overrides: Partial<AgendaEvent> = {}) =>
  ({
    responsibleId: 'agent-1',
    createdById: 'agent-1',
    audience: 'SHARED_TEAM',
    internal: false,
    type: 'VISIT',
    status: 'CONFIRMED',
    start: new Date('2026-11-04T13:30:00.000Z'),
    ...overrides,
  }) as AgendaEvent

describe('assertAgendaEventOpen', () => {
  it.each(['CONFIRMED', 'PENDING', 'RESCHEDULE', 'CANCELLED'] as const)(
    'accepts an event with status %s',
    (status) => {
      expect(() => assertAgendaEventOpen({ status })).not.toThrow()
    },
  )

  it.each(['COMPLETED', 'NO_SHOW'] as const)('rejects an event with outcome %s', (status) => {
    expect(() => assertAgendaEventOpen({ status })).toThrow(
      expect.objectContaining({ status: 409, code: 'AGENDA_EVENT_CLOSED' }),
    )
  })
})

describe('assertCanRecordAgendaOutcome', () => {
  it('the responsible broker records the outcome of the open event', () => {
    expect(() =>
      assertCanRecordAgendaOutcome('AGENT', 'agent-1', event({ audience: 'ASSIGNED_AGENT' })),
    ).not.toThrow()
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)(
    '%s cannot record an outcome, not even for an event they created',
    (role) => {
      expect(() =>
        assertCanRecordAgendaOutcome(role, 'user-1', event({ createdById: 'user-1' })),
      ).toThrow(expect.objectContaining({ status: 403, code: 'FORBIDDEN' }))
    },
  )

  it('the broker cannot record the outcome of an event assigned to another broker', () => {
    expect(() =>
      assertCanRecordAgendaOutcome('AGENT', 'agent-2', event({ audience: 'ASSIGNED_AGENT' })),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }))
  })

  it('the broker cannot change a recorded outcome', () => {
    expect(() =>
      assertCanRecordAgendaOutcome('AGENT', 'agent-1', event({ status: 'COMPLETED' })),
    ).toThrow(expect.objectContaining({ code: 'AGENDA_EVENT_CLOSED' }))
  })

  it('the OWNER corrects a recorded outcome', () => {
    expect(() =>
      assertCanRecordAgendaOutcome('OWNER', 'owner-1', event({ status: 'NO_SHOW' })),
    ).not.toThrow()
  })
})

describe('assertAgendaOutcomeAllowed', () => {
  it('accepts a completed visit with the interest given', () => {
    expect(() => assertAgendaOutcomeAllowed(event(), 'COMPLETED', 'HIGH', now)).not.toThrow()
  })

  it('accepts the record exactly at the start of the event', () => {
    expect(() =>
      assertAgendaOutcomeAllowed(event({ start: now }), 'COMPLETED', 'LOW', now),
    ).not.toThrow()
  })

  it('rejects an event that has not started yet', () => {
    expect(() =>
      assertAgendaOutcomeAllowed(
        event({ start: new Date(now.getTime() + 60_000) }),
        'COMPLETED',
        'HIGH',
        now,
      ),
    ).toThrow(expect.objectContaining({ status: 409, code: 'AGENDA_OUTCOME_BEFORE_START' }))
  })

  it('rejects a cancelled event', () => {
    expect(() =>
      assertAgendaOutcomeAllowed(event({ status: 'CANCELLED' }), 'COMPLETED', 'HIGH', now),
    ).toThrow(expect.objectContaining({ status: 409, code: 'AGENDA_OUTCOME_CANCELLED_EVENT' }))
  })

  it('requires the client interest for a completed visit', () => {
    expect(() => assertAgendaOutcomeAllowed(event(), 'COMPLETED', undefined, now)).toThrow(
      expect.objectContaining({ status: 400, code: 'AGENDA_VISIT_INTEREST_REQUIRED' }),
    )
  })

  it('accepts a completed meeting without interest and rejects interest outside a visit', () => {
    expect(() =>
      assertAgendaOutcomeAllowed(event({ type: 'MEETING' }), 'COMPLETED', undefined, now),
    ).not.toThrow()
    expect(() =>
      assertAgendaOutcomeAllowed(event({ type: 'MEETING' }), 'COMPLETED', 'LOW', now),
    ).toThrow(expect.objectContaining({ code: 'AGENDA_VISIT_INTEREST_NOT_ALLOWED' }))
  })

  it('rejects the interest when the client did not show up', () => {
    expect(() => assertAgendaOutcomeAllowed(event(), 'NO_SHOW', 'LOW', now)).toThrow(
      expect.objectContaining({ code: 'AGENDA_VISIT_INTEREST_NOT_ALLOWED' }),
    )
    expect(() => assertAgendaOutcomeAllowed(event(), 'NO_SHOW', undefined, now)).not.toThrow()
  })

  it('rejects client absence for an internal event', () => {
    expect(() =>
      assertAgendaOutcomeAllowed(
        event({ internal: true, type: 'MEETING' }),
        'NO_SHOW',
        undefined,
        now,
      ),
    ).toThrow(expect.objectContaining({ status: 400, code: 'AGENDA_NO_SHOW_INTERNAL_EVENT' }))
  })
})
