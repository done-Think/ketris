import { expect, it } from 'vitest'
import {
  createAgendaEventRequestSchema,
  updateAgendaEventRequestSchema,
  rescheduleAgendaEventRequestSchema,
  listAgendaEventsQuerySchema,
  cancelAgendaEventRequestSchema,
} from '../../schemas/agenda-event-input.schema'

const base = {
  title: 'Visita ao imóvel',
  propertyReference: 'Centro',
  start: '2031-03-01T15:00:00Z',
  durationMinutes: 60,
  participantName: 'Ana',
  participantPhone: '11999999999',
}
it('keeps all legitimate input links and rejects unknown fields', () => {
  const input = {
    ...base,
    ownerEmail: 'ana@example.test',
    participantEmails: ['lu@example.test'],
    notes: 'Contato autorizado',
    audience: 'SHARED_TEAM' as const,
    responsibleId: 'agent-1',
    outsideBusinessHoursConfirmed: false,
  }
  const parsed = createAgendaEventRequestSchema.parse(input)
  expect(parsed).toMatchObject({ ...input, start: new Date(input.start) })
  expect(createAgendaEventRequestSchema.safeParse({ ...input, unexpected: true }).success).toBe(
    false,
  )
})
it.each([
  [updateAgendaEventRequestSchema, { title: 'Reunião' }],
  [rescheduleAgendaEventRequestSchema, { start: base.start }],
  [listAgendaEventsQuerySchema, { from: base.start, to: '2031-03-02T15:00:00Z' }],
  [cancelAgendaEventRequestSchema, { reason: 'Cliente indisponível' }],
] as const)('rejects extra fields in all other input contracts', (schema, input) => {
  expect(schema.safeParse(input).success).toBe(true)
  expect(schema.safeParse({ ...input, unexpected: true }).success).toBe(false)
})
it.each([
  ['title', 200],
  ['participantName', 200],
  ['participantPhone', 32],
  ['propertyReference', 500],
  ['notes', 10000],
] as const)('applies the approved maximum of %s', (field, maximum) => {
  expect(
    createAgendaEventRequestSchema.safeParse({ ...base, [field]: 'a'.repeat(maximum) }).success,
  ).toBe(true)
  expect(
    createAgendaEventRequestSchema.safeParse({ ...base, [field]: 'a'.repeat(maximum + 1) }).success,
  ).toBe(false)
})
it('requires a reason on cancellation and on PATCH with status CANCELLED', () => {
  expect(cancelAgendaEventRequestSchema.safeParse({ reason: '   ' }).success).toBe(false)
  expect(updateAgendaEventRequestSchema.safeParse({ status: 'CANCELLED' }).success).toBe(false)
  expect(
    updateAgendaEventRequestSchema.safeParse({
      status: 'CANCELLED',
      cancellationReason: 'Cliente indisponível',
    }).success,
  ).toBe(true)
  expect(
    updateAgendaEventRequestSchema.safeParse({
      title: 'Reunião',
      cancellationReason: 'Texto avulso',
    }).success,
  ).toBe(false)
})
