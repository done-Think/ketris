import { describe, expect, it } from 'vitest'

import { monthBoundsInTimeZone } from '../../domain/platform-calendar'

const bounds = (reference: string, timeZone?: string) => {
  const { start, end } = monthBoundsInTimeZone(new Date(reference), timeZone)

  return { start: start.toISOString(), end: end.toISOString() }
}

describe('monthBoundsInTimeZone', () => {
  it('uses the São Paulo month by default, from 00:00 on day 1 to 00:00 of the next month', () => {
    expect(bounds('2026-10-15T15:00:00.000Z')).toEqual({
      start: '2026-10-01T03:00:00.000Z',
      end: '2026-11-01T03:00:00.000Z',
    })
  })

  it('late at night on the last day it is still the month that is ending', () => {
    expect(bounds('2026-11-01T02:59:59.999Z')).toEqual({
      start: '2026-10-01T03:00:00.000Z',
      end: '2026-11-01T03:00:00.000Z',
    })
  })

  it('at exactly 00:00 on day 1 it is already the new month', () => {
    expect(bounds('2026-11-01T03:00:00.000Z')).toEqual({
      start: '2026-11-01T03:00:00.000Z',
      end: '2026-12-01T03:00:00.000Z',
    })
  })

  it('rolls the year over from December to January', () => {
    expect(bounds('2026-12-31T23:00:00.000Z')).toEqual({
      start: '2026-12-01T03:00:00.000Z',
      end: '2027-01-01T03:00:00.000Z',
    })
  })

  it('respects daylight saving time when the time zone has it (São Paulo in 2018, New York)', () => {
    // Brazil still had daylight saving time in 2018 (UTC-2 from November 4th).
    expect(bounds('2018-11-20T12:00:00.000Z')).toEqual({
      start: '2018-11-01T03:00:00.000Z',
      end: '2018-12-01T02:00:00.000Z',
    })
    expect(bounds('2026-03-20T12:00:00.000Z', 'America/New_York')).toEqual({
      start: '2026-03-01T05:00:00.000Z',
      end: '2026-04-01T04:00:00.000Z',
    })
  })

  it('works in time zones ahead of UTC', () => {
    expect(bounds('2026-09-30T16:00:00.000Z', 'Asia/Tokyo')).toEqual({
      start: '2026-09-30T15:00:00.000Z',
      end: '2026-10-31T15:00:00.000Z',
    })
  })

  it('gets midnight right when the clock changes on day 1 itself (Sydney, October 1, 2028 and April 1, 2029)', () => {
    // Daylight saving starts on 2028-10-01 at 02:00 and ends on 2029-04-01 at 03:00, so the offset
    // at midnight differs from the offset a few hours later on the same day.
    expect(bounds('2028-10-15T00:00:00.000Z', 'Australia/Sydney')).toEqual({
      start: '2028-09-30T14:00:00.000Z',
      end: '2028-10-31T13:00:00.000Z',
    })
    expect(bounds('2029-04-15T00:00:00.000Z', 'Australia/Sydney')).toEqual({
      start: '2029-03-31T13:00:00.000Z',
      end: '2029-04-30T14:00:00.000Z',
    })
  })
})
