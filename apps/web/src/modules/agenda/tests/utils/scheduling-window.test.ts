import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import {
  computeEarliestSchedulableSlot,
  isWithinBusinessHours,
  meetsMinimumAdvanceNotice,
} from '../../utils/scheduling-window'

describe('meetsMinimumAdvanceNotice', () => {
  const now = dayjs('2026-09-29T09:00:00')

  it('rejects a time less than 3 hours ahead', () => {
    expect(meetsMinimumAdvanceNotice(now.add(2, 'hour'), now)).toBe(false)
  })

  it('accepts a time exactly 3 hours ahead', () => {
    expect(meetsMinimumAdvanceNotice(now.add(3, 'hour'), now)).toBe(true)
  })

  it('rejects a time in the past', () => {
    expect(meetsMinimumAdvanceNotice(now.subtract(1, 'hour'), now)).toBe(false)
  })
})

describe('isWithinBusinessHours', () => {
  it('accepts times between 08:00 and 18:00', () => {
    expect(isWithinBusinessHours(dayjs('2026-09-29T08:00:00-03:00'))).toBe(true)
    expect(isWithinBusinessHours(dayjs('2026-09-29T12:30:00-03:00'))).toBe(true)
    expect(isWithinBusinessHours(dayjs('2026-09-29T18:00:00-03:00'))).toBe(true)
  })

  it('rejects times before 08:00 or after 18:00', () => {
    expect(isWithinBusinessHours(dayjs('2026-09-29T07:59:00-03:00'))).toBe(false)
    expect(isWithinBusinessHours(dayjs('2026-09-29T18:01:00-03:00'))).toBe(false)
    expect(isWithinBusinessHours(dayjs('2026-09-29T22:00:00-03:00'))).toBe(false)
  })
})

describe('computeEarliestSchedulableSlot', () => {
  it('rounds seconds up without violating the three-hour minimum', () => {
    const now = dayjs('2026-09-29T09:15:30')
    const slot = computeEarliestSchedulableSlot(now)
    expect(slot.format('HH:mm')).toBe('12:30')
    expect(meetsMinimumAdvanceNotice(slot, now)).toBe(true)
  })
  it('adds 3 hours and rounds up to the next half hour when the result falls in business hours', () => {
    const now = dayjs('2026-09-29T09:10:00')
    const slot = computeEarliestSchedulableSlot(now)

    expect(slot.format('YYYY-MM-DD HH:mm')).toBe('2026-09-29 12:30')
  })

  it('keeps early morning slots available for confirmation', () => {
    const now = dayjs('2026-09-29T03:00:00')
    const slot = computeEarliestSchedulableSlot(now)

    expect(slot.format('YYYY-MM-DD HH:mm')).toBe('2026-09-29 06:00')
  })

  it('keeps evening slots available for confirmation', () => {
    const now = dayjs('2026-09-29T16:30:00')
    const slot = computeEarliestSchedulableSlot(now)

    expect(slot.format('YYYY-MM-DD HH:mm')).toBe('2026-09-29 19:30')
  })
})
