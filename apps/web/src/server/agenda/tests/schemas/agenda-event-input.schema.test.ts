import { describe, expect, it } from 'vitest'

import {
  createAgendaEventRequestSchema,
  listAgendaEventsQuerySchema,
  recordAgendaEventOutcomeRequestSchema,
  rescheduleAgendaEventRequestSchema,
  updateAgendaEventRequestSchema,
} from '../../schemas/agenda-event-input.schema'

describe('createAgendaEventRequestSchema', () => {
  const base = {
    title: 'Visita ao imóvel',
    start: '2026-10-01T13:00:00.000Z',
    durationMinutes: 60,
    participantName: 'Ana',
    participantPhone: '(11) 99999-0000',
  }

  it('accepts an internal team event without client contact or property', () => {
    expect(
      createAgendaEventRequestSchema.parse({
        title: base.title,
        start: base.start,
        durationMinutes: 60,
        internal: true,
        audience: 'ALL_AGENTS',
      }),
    ).toMatchObject({
      internal: true,
      audience: 'ALL_AGENTS',
      participantName: '',
      participantPhone: '',
    })
  })

  it('keeps contact and property mandatory for client events', () => {
    expect(
      createAgendaEventRequestSchema.safeParse({
        title: base.title,
        start: base.start,
        durationMinutes: 60,
        internal: false,
        audience: 'ALL_AGENTS',
      }).success,
    ).toBe(false)
  })

  it('requires an explicit audience for internal events', () => {
    expect(createAgendaEventRequestSchema.safeParse({ ...base, internal: true }).success).toBe(
      false,
    )
  })

  it('accepts a valid payload with propertyId', () => {
    const result = createAgendaEventRequestSchema.safeParse({ ...base, propertyId: 'property-1' })

    expect(result.success).toBe(true)
  })

  it('accepts a valid payload with propertyReference', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyReference: 'Apto fora da carteira',
    })

    expect(result.success).toBe(true)
  })

  it('rejects when neither propertyId nor propertyReference is given', () => {
    const result = createAgendaEventRequestSchema.safeParse(base)

    expect(result.success).toBe(false)
  })

  it('rejects a duration shorter than 15 minutes', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyId: 'property-1',
      durationMinutes: 10,
    })

    expect(result.success).toBe(false)
  })

  it('rejects a visit (kind VISIT) shorter than 30 minutes', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyId: 'property-1',
      kind: 'VISIT',
      durationMinutes: 15,
    })

    expect(result.success).toBe(false)
  })

  it('accepts a visit (kind VISIT) of 30 minutes or more', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyId: 'property-1',
      kind: 'VISIT',
      durationMinutes: 30,
    })

    expect(result.success).toBe(true)
  })

  it('does not require 30 minutes for other event kinds', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyId: 'property-1',
      kind: 'FOLLOW_UP',
      durationMinutes: 15,
    })

    expect(result.success).toBe(true)
  })

  it('rejects a title that is too short', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyId: 'property-1',
      title: 'Vi',
    })

    expect(result.success).toBe(false)
  })

  it('accepts optional ownerEmail and participantEmails', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyReference: 'Apto',
      ownerEmail: 'locatario@ketris.dev',
      participantEmails: ['fiador@ketris.dev'],
    })

    expect(result.success).toBe(true)
  })

  it('rejects an invalid link email', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyReference: 'Apto',
      participantEmails: ['nao-e-email'],
    })

    expect(result.success).toBe(false)
  })

  it('rejects more than 20 participants', () => {
    const result = createAgendaEventRequestSchema.safeParse({
      ...base,
      propertyReference: 'Apto',
      participantEmails: Array.from({ length: 21 }, (_, index) => `p${index}@ketris.dev`),
    })

    expect(result.success).toBe(false)
  })
})

describe('updateAgendaEventRequestSchema', () => {
  it('rejects an empty object', () => {
    const result = updateAgendaEventRequestSchema.safeParse({})

    expect(result.success).toBe(false)
  })

  it('accepts a partial update of a single field', () => {
    const result = updateAgendaEventRequestSchema.safeParse({ status: 'PENDING' })

    expect(result.success).toBe(true)
  })

  it('accepts ownerEmail null (remove the owner) and participantEmails [] (remove all)', () => {
    expect(updateAgendaEventRequestSchema.safeParse({ ownerEmail: null }).success).toBe(true)
    expect(updateAgendaEventRequestSchema.safeParse({ participantEmails: [] }).success).toBe(true)
  })
})

describe('rescheduleAgendaEventRequestSchema', () => {
  it('accepts only start, without durationMinutes', () => {
    const result = rescheduleAgendaEventRequestSchema.safeParse({
      start: '2026-10-02T10:00:00.000Z',
    })

    expect(result.success).toBe(true)
  })
})

describe('listAgendaEventsQuerySchema', () => {
  it('accepts valid from and to', () => {
    const result = listAgendaEventsQuerySchema.safeParse({
      from: '2026-10-01T00:00:00.000Z',
      to: '2026-10-08T00:00:00.000Z',
    })

    expect(result.success).toBe(true)
  })

  it('rejects when from or to is missing', () => {
    const result = listAgendaEventsQuerySchema.safeParse({ from: '2026-10-01T00:00:00.000Z' })

    expect(result.success).toBe(false)
  })
})

describe('recordAgendaEventOutcomeRequestSchema', () => {
  it('accepts a completed visit with interest and trims the notes', () => {
    expect(
      recordAgendaEventOutcomeRequestSchema.parse({
        outcome: 'COMPLETED',
        visitInterest: 'HIGH',
        notes: '  Quer proposta.  ',
      }),
    ).toEqual({ outcome: 'COMPLETED', visitInterest: 'HIGH', notes: 'Quer proposta.' })
  })

  it('accepts client absence without interest', () => {
    expect(recordAgendaEventOutcomeRequestSchema.parse({ outcome: 'NO_SHOW' })).toEqual({
      outcome: 'NO_SHOW',
    })
  })

  it('rejects the interest when the client did not show up', () => {
    const result = recordAgendaEventOutcomeRequestSchema.safeParse({
      outcome: 'NO_SHOW',
      visitInterest: 'LOW',
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['visitInterest'])
  })

  it.each([
    { outcome: 'CANCELLED' },
    { outcome: 'COMPLETED', visitInterest: 'VERY_HIGH' },
    { outcome: 'COMPLETED', notes: 'x'.repeat(10001) },
    { outcome: 'COMPLETED', status: 'COMPLETED' },
  ])('rejects the invalid body %o', (body) => {
    expect(recordAgendaEventOutcomeRequestSchema.safeParse(body).success).toBe(false)
  })
})

describe('updateAgendaEventRequestSchema and the outcome statuses', () => {
  it.each(['COMPLETED', 'NO_SHOW'])('does not let an edit set the status %s', (status) => {
    expect(updateAgendaEventRequestSchema.safeParse({ status }).success).toBe(false)
  })
})
