import { afterEach, describe, expect, it } from 'vitest'

import { agendaWallClock, agendaWallClockToDate } from '../utils/agenda-scheduling'

const originalTimeZone = process.env.TZ

afterEach(() => {
  process.env.TZ = originalTimeZone
})

describe.each(['UTC', 'Asia/Tokyo', 'America/Manaus'])('agenda wall clock with TZ=%s', (zone) => {
  it('reads the typed date and time in São Paulo', () => {
    process.env.TZ = zone
    expect(agendaWallClockToDate('2026-12-10', '10:00').toISOString()).toBe(
      '2026-12-10T13:00:00.000Z',
    )
  })

  it('shows an instant as the São Paulo date and time', () => {
    process.env.TZ = zone
    expect(agendaWallClock(new Date('2026-12-11T01:30:00.000Z'))).toEqual({
      date: '2026-12-10',
      time: '22:30',
    })
  })
})

describe('agendaWallClockToDate', () => {
  it('returns an invalid date for an incomplete value', () => {
    expect(Number.isNaN(agendaWallClockToDate('2026-12-10', '').getTime())).toBe(true)
    expect(Number.isNaN(agendaWallClockToDate('', '10:00').getTime())).toBe(true)
  })
})
