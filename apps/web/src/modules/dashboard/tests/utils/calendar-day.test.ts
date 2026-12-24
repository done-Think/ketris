import { describe, expect, it } from 'vitest'

import {
  daysUntilCalendarDay,
  formatCalendarDay,
  planReferenceDay,
  trialEndDay,
} from '../../utils/calendar-day'
import { apiExpiredTrialAccess, apiTrialSubscription } from '../fixtures/dashboard'

const format = {
  dateTime: (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('pt-BR', options).format(date),
}

describe('formatCalendarDay', () => {
  it('shows the day as dd/MM/yyyy without shifting it by the time zone', () => {
    expect(formatCalendarDay(format as never, '2027-04-10')).toBe('10/04/2027')
  })
})

describe('daysUntilCalendarDay', () => {
  it('counts Brasília calendar days', () => {
    expect(daysUntilCalendarDay('2027-04-10', new Date('2027-04-05T15:00:00.000Z'))).toBe(5)
    expect(daysUntilCalendarDay('2027-04-10', new Date('2027-04-11T02:30:00.000Z'))).toBe(0)
    expect(daysUntilCalendarDay('2027-04-10', new Date('2027-04-11T03:00:00.000Z'))).toBe(-1)
  })
})

describe('planReferenceDay', () => {
  it('prefers the access date and falls back to the trial end day', () => {
    expect(
      planReferenceDay(
        { ...apiTrialSubscription, accessUntil: '2027-04-10' },
        apiExpiredTrialAccess,
      ),
    ).toBe('2027-04-10')
    expect(planReferenceDay(apiTrialSubscription, apiExpiredTrialAccess)).toBe('2026-12-10')
    expect(planReferenceDay(apiTrialSubscription, undefined)).toBeNull()
  })
})

describe('trialEndDay', () => {
  it('returns the Brasília day of the trial end', () => {
    expect(trialEndDay(apiExpiredTrialAccess)).toBe('2026-12-10')
    expect(trialEndDay({ ...apiExpiredTrialAccess, trialEndsAt: '2026-12-11T02:30:00.000Z' })).toBe(
      '2026-12-10',
    )
    expect(trialEndDay({ ...apiExpiredTrialAccess, trialEndsAt: null })).toBeNull()
    expect(trialEndDay(undefined)).toBeNull()
  })
})
