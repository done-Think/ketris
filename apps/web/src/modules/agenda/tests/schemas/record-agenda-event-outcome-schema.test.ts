import { describe, expect, it } from 'vitest'

import { buildRecordAgendaEventOutcomeSchema } from '../../schemas/record-agenda-event-outcome-schema'

const t = (key: string) => key

describe('buildRecordAgendaEventOutcomeSchema', () => {
  it('requires the interest for a completed visit', () => {
    const result = buildRecordAgendaEventOutcomeSchema(t, 'VISIT').safeParse({
      outcome: 'COMPLETED',
      visitInterest: null,
      notes: '',
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({
      path: ['visitInterest'],
      message: 'visitInterestRequired',
    })
  })

  it('does not require the interest when the client did not show up or the event is not a visit', () => {
    expect(
      buildRecordAgendaEventOutcomeSchema(t, 'VISIT').safeParse({
        outcome: 'NO_SHOW',
        visitInterest: null,
        notes: '',
      }).success,
    ).toBe(true)
    expect(
      buildRecordAgendaEventOutcomeSchema(t, 'MEETING').safeParse({
        outcome: 'COMPLETED',
        visitInterest: null,
        notes: '',
      }).success,
    ).toBe(true)
  })

  it('limits the length of the notes', () => {
    const result = buildRecordAgendaEventOutcomeSchema(t, 'MEETING').safeParse({
      outcome: 'COMPLETED',
      visitInterest: null,
      notes: 'x'.repeat(10001),
    })

    expect(result.error?.issues[0]?.message).toBe('notesTooLong')
  })
})
