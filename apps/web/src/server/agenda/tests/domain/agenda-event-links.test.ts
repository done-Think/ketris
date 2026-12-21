import { describe, expect, it } from 'vitest'

import { normalizeAgendaEventLinks } from '../../domain/agenda-event-links'

describe('normalizeAgendaEventLinks', () => {
  it('normalizes participant emails and removes duplicates', () => {
    expect(
      normalizeAgendaEventLinks({
        ownerEmail: '  Ana@Ketris.Dev ',
        participantEmails: ['B@ketris.dev', 'b@ketris.dev ', 'c@ketris.dev'],
      }),
    ).toEqual({
      ownerEmail: 'ana@ketris.dev',
      participantEmails: ['b@ketris.dev', 'c@ketris.dev'],
    })
  })

  it('keeps the edit semantics: omitted keeps, null removes the owner, [] removes the participants', () => {
    expect(normalizeAgendaEventLinks({})).toEqual({
      ownerEmail: undefined,
      participantEmails: undefined,
    })
    expect(normalizeAgendaEventLinks({ ownerEmail: null, participantEmails: [] })).toEqual({
      ownerEmail: null,
      participantEmails: [],
    })
  })
})
