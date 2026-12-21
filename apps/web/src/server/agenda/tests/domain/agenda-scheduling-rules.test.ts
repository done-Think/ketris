import { describe, expect, it } from 'vitest'

import { assertWithinAgendaSchedulingWindow } from '../../domain/agenda-scheduling-rules'
import {
  AgendaMinimumAdvanceNoticeError,
  AgendaOutsideBusinessHoursError,
  AgendaTimeSlotInvalidError,
} from '../../domain/errors'

const now = new Date('2026-09-29T12:00:00.000Z')

describe('assertWithinAgendaSchedulingWindow', () => {
  it.each([
    '2026-09-29T18:15:00Z',
    '2026-09-29T18:45:00Z',
    '2026-09-29T18:30:01Z',
    '2026-09-29T18:30:00.001Z',
  ])('rejects off-grid starts even when business hours are confirmed: %s', (start) => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date(start), now, {
        outsideBusinessHoursConfirmed: true,
      }),
    ).toThrow(AgendaTimeSlotInvalidError)
  })
  it('allows an unchanged legacy start when changing its duration', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T18:15:00Z'), now, {
        unchangedStart: true,
        durationMinutes: 30,
      }),
    ).not.toThrow()
  })
  it('allows an explicitly confirmed outside-hours period', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T23:00:00Z'), now, {
        durationMinutes: 60,
        outsideBusinessHoursConfirmed: true,
      }),
    ).not.toThrow()
  })
  it('warns for an event starting inside hours but ending after 18:00', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T20:30:00Z'), now, {
        durationMinutes: 60,
      }),
    ).toThrow(AgendaOutsideBusinessHoursError)
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T20:30:00Z'), now, {
        durationMinutes: 30,
      }),
    ).not.toThrow()
  })
  it('keeps minimum advance notice mandatory after outside-hours confirmation', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date(now.getTime() + 60000), now, {
        outsideBusinessHoursConfirmed: true,
      }),
    ).toThrow(AgendaMinimumAdvanceNoticeError)
  })
  it('requires confirmation when a period crosses midnight', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-30T02:30:00Z'), now, {
        durationMinutes: 90,
      }),
    ).toThrow(AgendaOutsideBusinessHoursError)
  })
  it('accepts a time at least 3 hours ahead within business hours', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T18:00:00.000Z'), now),
    ).not.toThrow()
  })

  it('throws AgendaMinimumAdvanceNoticeError when less than 3 hours are left', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T14:00:00.000Z'), now),
    ).toThrow(AgendaMinimumAdvanceNoticeError)
  })

  it('throws AgendaMinimumAdvanceNoticeError for a time in the past', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-28T12:00:00.000Z'), now),
    ).toThrow(AgendaMinimumAdvanceNoticeError)
  })

  it('throws AgendaOutsideBusinessHoursError before 08:00 (Brasília time)', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-30T10:00:00.000Z'), now),
    ).toThrow(AgendaOutsideBusinessHoursError)
  })

  it('throws AgendaOutsideBusinessHoursError after 18:00 (Brasília time)', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T22:00:00.000Z'), now),
    ).toThrow(AgendaOutsideBusinessHoursError)
  })

  it('accepts exactly 08:00 and 18:00 Brasília time', () => {
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-30T11:00:00.000Z'), now),
    ).not.toThrow()
    expect(() =>
      assertWithinAgendaSchedulingWindow(new Date('2026-09-29T21:00:00.000Z'), now),
    ).not.toThrow()
  })
})
