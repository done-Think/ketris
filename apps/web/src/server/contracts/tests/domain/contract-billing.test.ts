import { describe, expect, it } from 'vitest'
import {
  computeFirstDueDate,
  computeRentDueDates,
  MAX_RENT_CHARGES_PER_CONTRACT,
} from '../../domain/contract-billing'

const day = (year: number, month: number, date: number) => new Date(Date.UTC(year, month - 1, date))

describe('computeFirstDueDate', () => {
  const startedLongAgo = day(2020, 1, 1)

  it('is due in the same month when the contract is signed on the due day itself', () => {
    expect(computeFirstDueDate(16, startedLongAgo, new Date('2026-11-16T13:00:00Z'))).toEqual(
      day(2026, 11, 16),
    )
  })

  it('is due on the same day even when signed late at night in São Paulo', () => {
    expect(computeFirstDueDate(16, startedLongAgo, new Date('2026-11-17T02:30:00Z'))).toEqual(
      day(2026, 11, 16),
    )
  })

  it('uses the São Paulo date, not the server date, at the turn of the month', () => {
    expect(computeFirstDueDate(30, startedLongAgo, new Date('2026-12-01T01:00:00Z'))).toEqual(
      day(2026, 11, 30),
    )
  })

  it('moves to the next month when the due day has already passed', () => {
    expect(computeFirstDueDate(10, startedLongAgo, new Date('2026-11-20T15:00:00Z'))).toEqual(
      day(2026, 12, 10),
    )
  })

  it('rolls over to the next year when the December due date has already passed', () => {
    expect(computeFirstDueDate(5, startedLongAgo, new Date('2026-12-20T15:00:00Z'))).toEqual(
      day(2027, 1, 5),
    )
  })

  it('caps dueDay=31 at the last day of February', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2027-02-10T15:00:00Z'))).toEqual(
      day(2027, 2, 28),
    )
  })

  it('caps dueDay=31 at day 29 in a leap year', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2028-02-10T15:00:00Z'))).toEqual(
      day(2028, 2, 29),
    )
  })

  it('caps at the last day of the next month when the current month is past the due day', () => {
    expect(computeFirstDueDate(31, startedLongAgo, new Date('2027-01-31T23:00:00Z'))).toEqual(
      day(2027, 1, 31),
    )
    expect(computeFirstDueDate(30, startedLongAgo, new Date('2027-01-31T15:00:00Z'))).toEqual(
      day(2027, 2, 28),
    )
  })

  it('does not charge before the lease starts', () => {
    expect(computeFirstDueDate(10, day(2027, 1, 1), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 1, 10),
    )
  })

  it('is due on the start day itself when it matches the due day', () => {
    expect(computeFirstDueDate(10, day(2027, 1, 10), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 1, 10),
    )
  })

  it('moves to the month after the start when the start is after the due day', () => {
    expect(computeFirstDueDate(5, day(2027, 1, 20), new Date('2026-12-03T15:00:00Z'))).toEqual(
      day(2027, 2, 5),
    )
  })

  it('returns the date at midnight UTC, like manual charges', () => {
    const dueDate = computeFirstDueDate(16, startedLongAgo, new Date('2026-11-16T13:00:00Z'))
    expect(dueDate.toISOString()).toBe('2026-11-16T00:00:00.000Z')
  })
})

describe('computeRentDueDates', () => {
  const now = new Date('2026-12-03T15:00:00Z')

  it('generates one due date per month from the first one until the contract ends', () => {
    const dates = computeRentDueDates(10, day(2027, 1, 1), day(2027, 12, 31), now)
    expect(dates).toHaveLength(12)
    expect(dates[0]).toEqual(day(2027, 1, 10))
    expect(dates[11]).toEqual(day(2027, 12, 10))
  })

  it('does not generate a due date after the contract ends', () => {
    const dates = computeRentDueDates(20, day(2027, 1, 1), day(2027, 3, 15), now)
    expect(dates).toEqual([day(2027, 1, 20), day(2027, 2, 20)])
  })

  it('keeps the due day in short months and goes back to it in long ones', () => {
    const dates = computeRentDueDates(31, day(2027, 1, 1), day(2027, 4, 30), now)
    expect(dates).toEqual([day(2027, 1, 31), day(2027, 2, 28), day(2027, 3, 31), day(2027, 4, 30)])
  })

  it('crosses the turn of the year', () => {
    const dates = computeRentDueDates(5, day(2026, 11, 1), day(2027, 2, 28), now)
    expect(dates).toEqual([day(2026, 12, 5), day(2027, 1, 5), day(2027, 2, 5)])
  })

  it('starts at the next due date when the contract has already started', () => {
    const dates = computeRentDueDates(5, day(2026, 6, 1), day(2027, 1, 31), now)
    expect(dates[0]).toEqual(day(2026, 12, 5))
    expect(dates).toHaveLength(2)
  })

  it('returns at least the first charge when the contract has already ended', () => {
    expect(computeRentDueDates(5, day(2020, 1, 1), day(2020, 12, 31), now)).toEqual([
      day(2026, 12, 5),
    ])
  })

  it('limits the number of generated charges', () => {
    const dates = computeRentDueDates(5, day(2027, 1, 1), day(2200, 1, 1), now)
    expect(dates).toHaveLength(MAX_RENT_CHARGES_PER_CONTRACT)
  })
})
