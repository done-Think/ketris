import { describe, expect, it } from 'vitest'

import { calendarDate, monthDate, monthKey, recentMonths, recentYears } from '../../utils/month'

describe('month utils', () => {
  it('builds the month key in São Paulo, whatever the UTC day is', () => {
    expect(monthKey(new Date('2026-12-01T02:59:59.000Z'))).toBe('2026-11')
    expect(monthKey(new Date('2026-12-01T03:00:00.000Z'))).toBe('2026-12')
    expect(monthKey(new Date('2027-01-01T02:30:00.000Z'))).toBe('2026-12')
  })

  it('lists recent months, newest first, across the year boundary', () => {
    expect(recentMonths('2026-02', 4)).toEqual(['2026-02', '2026-01', '2025-12', '2025-11'])
    expect(recentMonths('2026-12', 12)).toHaveLength(12)
    expect(recentMonths('2026-12', 12).at(-1)).toBe('2026-01')
  })

  it('lists recent calendar years, newest first', () => {
    expect(recentYears('2027-01', 3)).toEqual([2027, 2026, 2025])
  })

  it('parses month and calendar dates at noon UTC to avoid day shifts', () => {
    expect(monthDate('2026-10').toISOString()).toBe('2026-10-01T12:00:00.000Z')
    expect(calendarDate('2026-10-31T00:00:00.000Z').toISOString()).toBe('2026-10-31T12:00:00.000Z')
  })
})
