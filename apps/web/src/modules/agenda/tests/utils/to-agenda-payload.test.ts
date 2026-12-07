import { afterEach, describe, expect, it } from 'vitest'

import type { AgendaEventFormValues } from '../../types/agenda-event'
import { getEventEndTime } from '../../utils/agenda-calendar'
import { toCreateAgendaPayload, toUpdateAgendaPayload } from '../../utils/to-agenda-payload'

const originalTimeZone = process.env.TZ

const formValues: AgendaEventFormValues = {
  title: 'Visita',
  internal: false,
  audience: 'SHARED_TEAM',
  responsibleId: '',
  customProperty: '',
  durationMinutes: 60,
  kind: 'VISIT',
  notes: '',
  participant: 'Ana',
  phone: '11999990000',
  propertyId: '',
  scheduledDate: '2026-12-10',
  scheduledTime: '10:00',
  outsideBusinessHoursConfirmed: false,
}

afterEach(() => {
  process.env.TZ = originalTimeZone
})

describe('agenda payload with the browser in UTC', () => {
  it('sends the typed time as São Paulo time when creating', () => {
    process.env.TZ = 'UTC'
    expect(toCreateAgendaPayload(formValues, '').start).toBe('2026-12-10T13:00:00.000Z')
  })

  it('sends the typed time as São Paulo time when editing', () => {
    process.env.TZ = 'UTC'
    expect(toUpdateAgendaPayload(formValues).start).toBe('2026-12-10T13:00:00.000Z')
  })

  it('computes the end time on the São Paulo clock', () => {
    process.env.TZ = 'UTC'
    expect(
      getEventEndTime({ scheduledDate: '2026-12-10', time: '17:30', durationMinutes: 90 }),
    ).toBe('19:00')
  })
})
