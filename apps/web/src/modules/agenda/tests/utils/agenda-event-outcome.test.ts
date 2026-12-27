import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import {
  buildFollowUpFormValues,
  canRecordAgendaEventOutcome,
  getAgendaEventDisplayStatus,
  getAgendaEventPresentation,
  isAgendaEventAwaitingOutcome,
  toRecordAgendaEventOutcomePayload,
} from '../../utils/agenda-event-outcome'
import { agendaEventFixture } from '../fixtures/agenda-event'

const startedAt = dayjs('2031-03-01T12:30:00-03:00')
const endedAt = dayjs('2031-03-01T13:00:00-03:00')
const beforeStart = dayjs('2031-03-01T11:59:00-03:00')
const agent = { role: 'AGENT' as const, userId: 'agent-1' }
const owner = { role: 'OWNER' as const, userId: 'owner-1' }

describe('canRecordAgendaEventOutcome', () => {
  it('lets the team record the outcome from the start of the event', () => {
    const event = agendaEventFixture()

    expect(canRecordAgendaEventOutcome(agent, event, startedAt)).toBe(true)
    expect(canRecordAgendaEventOutcome(owner, event, startedAt)).toBe(true)
    expect(canRecordAgendaEventOutcome(agent, event, beforeStart)).toBe(false)
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('does not let %s record the outcome', (role) => {
    const event = agendaEventFixture({ createdById: 'user-1', responsibleId: 'user-1' })

    expect(canRecordAgendaEventOutcome({ role, userId: 'user-1' }, event, startedAt)).toBe(false)
  })

  it('follows the edit rule: a broker cannot record the outcome of an event assigned to another broker', () => {
    const event = agendaEventFixture({ audience: 'ASSIGNED_AGENT', responsibleId: 'agent-2' })

    expect(canRecordAgendaEventOutcome(agent, event, startedAt)).toBe(false)
  })

  it('only the manager corrects a recorded outcome, and a cancelled event never gets one', () => {
    const closed = agendaEventFixture({ status: 'COMPLETED' })

    expect(canRecordAgendaEventOutcome(agent, closed, startedAt)).toBe(false)
    expect(canRecordAgendaEventOutcome(owner, closed, startedAt)).toBe(true)
    expect(
      canRecordAgendaEventOutcome(owner, agendaEventFixture({ status: 'CANCELLED' }), startedAt),
    ).toBe(false)
    expect(canRecordAgendaEventOutcome(owner, null, startedAt)).toBe(false)
  })
})

describe('displayed status', () => {
  it('marks the event as awaiting outcome only after it ends and while it has no outcome', () => {
    const event = agendaEventFixture()

    expect(isAgendaEventAwaitingOutcome(event, startedAt)).toBe(false)
    expect(isAgendaEventAwaitingOutcome(event, endedAt)).toBe(true)
    expect(getAgendaEventDisplayStatus(event, endedAt)).toBe('AWAITING_OUTCOME')
    expect(getAgendaEventDisplayStatus(agendaEventFixture({ status: 'NO_SHOW' }), endedAt)).toBe(
      'NO_SHOW',
    )
    expect(isAgendaEventAwaitingOutcome(agendaEventFixture({ status: 'CANCELLED' }), endedAt)).toBe(
      false,
    )
  })
})

describe('toRecordAgendaEventOutcomePayload', () => {
  it('sends the interest only for a completed visit and omits blank notes', () => {
    const visit = agendaEventFixture({ apiKind: 'VISIT' })

    expect(
      toRecordAgendaEventOutcomePayload(
        { email: '', outcome: 'COMPLETED', visitInterest: 'HIGH', notes: '  Quer proposta.  ' },
        visit,
      ),
    ).toEqual({
      outcome: 'COMPLETED',
      participantEmail: null,
      visitInterest: 'HIGH',
      notes: 'Quer proposta.',
    })
    expect(
      toRecordAgendaEventOutcomePayload(
        { email: ' lia@cliente.com ', outcome: 'COMPLETED', visitInterest: 'HIGH', notes: '' },
        visit,
      ),
    ).toEqual({ outcome: 'COMPLETED', participantEmail: 'lia@cliente.com', visitInterest: 'HIGH' })
    expect(
      toRecordAgendaEventOutcomePayload(
        { email: 'lia@cliente.com', outcome: 'COMPLETED', visitInterest: 'HIGH', notes: '' },
        agendaEventFixture({ apiKind: 'VISIT', internal: true }),
      ),
    ).toEqual({ outcome: 'COMPLETED', visitInterest: 'HIGH' })
    expect(
      toRecordAgendaEventOutcomePayload(
        { email: '', outcome: 'NO_SHOW', visitInterest: 'HIGH', notes: '   ' },
        visit,
      ),
    ).toEqual({ outcome: 'NO_SHOW' })
    expect(
      toRecordAgendaEventOutcomePayload(
        { email: '', outcome: 'COMPLETED', visitInterest: 'LOW', notes: '' },
        agendaEventFixture({ apiKind: 'MEETING' }),
      ),
    ).toEqual({ outcome: 'COMPLETED' })
  })
})

describe('buildFollowUpFormValues', () => {
  it('reuses the client, phone and registered property as a follow-up', () => {
    const event = agendaEventFixture({ propertyId: 'property-1', property: 'Studio' })

    expect(buildFollowUpFormValues(event, 'Retorno: Reunião', false)).toEqual({
      title: 'Retorno: Reunião',
      kind: 'FOLLOW_UP',
      participant: 'Ana',
      phone: '11999999999',
      email: '',
      propertyId: 'property-1',
      customProperty: '',
    })
  })

  it('uses the free-text reference when there is no registered property and keeps the recipient for the manager', () => {
    const event = agendaEventFixture({
      propertyId: null,
      property: 'Sítio da estrada velha',
      audience: 'ASSIGNED_AGENT',
      responsibleId: 'agent-1',
    })

    expect(buildFollowUpFormValues(event, 'Retorno', true)).toMatchObject({
      propertyId: 'other',
      customProperty: 'Sítio da estrada velha',
      audience: 'ASSIGNED_AGENT',
      internal: false,
      responsibleId: 'agent-1',
    })
  })
})

describe('getAgendaEventPresentation', () => {
  it('changes the tone only when the displayed status differs from the saved status', () => {
    const event = agendaEventFixture({ tone: 'primary' })

    expect(getAgendaEventPresentation(event, startedAt)).toMatchObject({
      displayStatus: 'CONFIRMED',
      tone: 'primary',
      StatusIcon: undefined,
    })
    expect(getAgendaEventPresentation(event, endedAt)).toMatchObject({
      displayStatus: 'AWAITING_OUTCOME',
      tone: 'warning',
    })
    expect(getAgendaEventPresentation(event, endedAt).StatusIcon).toBeDefined()
  })
})
