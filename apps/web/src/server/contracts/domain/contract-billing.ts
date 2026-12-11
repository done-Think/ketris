import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

function dueDateInMonth(dueDay: number, year: number, month: number): Date {
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(dueDay, lastDayOfMonth)))
}

function toCalendarDate(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function nextDueDateOnOrAfter(dueDay: number, calendarDate: Date): Date {
  const year = calendarDate.getUTCFullYear()
  const month = calendarDate.getUTCMonth()
  const candidate = dueDateInMonth(dueDay, year, month)
  return candidate >= calendarDate ? candidate : dueDateInMonth(dueDay, year, month + 1)
}

export function computeFirstDueDate(dueDay: number, startDate: Date, now: Date): Date {
  const today = calendarDateInTimeZone(now)
  const start = toCalendarDate(startDate)
  return nextDueDateOnOrAfter(dueDay, start > today ? start : today)
}

/** Longest run of monthly charges created at activation (10 years), so a typo in the end date cannot create thousands of rows. */
export const MAX_RENT_CHARGES_PER_CONTRACT = 120

/**
 * Due dates of every monthly rent of the contract: from the first due date up to the end date,
 * one per month on the due day. A contract whose period already ended still gets its first one.
 */
export function computeRentDueDates(
  dueDay: number,
  startDate: Date,
  endDate: Date,
  now: Date,
): Date[] {
  const first = computeFirstDueDate(dueDay, startDate, now)
  const end = toCalendarDate(endDate)
  const dueDates = [first]
  for (let month = 1; dueDates.length < MAX_RENT_CHARGES_PER_CONTRACT; month += 1) {
    const next = dueDateInMonth(dueDay, first.getUTCFullYear(), first.getUTCMonth() + month)
    if (next > end) break
    dueDates.push(next)
  }
  return dueDates
}

/**
 * Due dates of the rents added when a contract is renewed: one per month on the due day, from the
 * month after the last one already charged up to the new end date.
 */
export function computeRenewalDueDates(
  dueDay: number,
  lastChargedDueDate: Date,
  newEndDate: Date,
): Date[] {
  const last = toCalendarDate(lastChargedDueDate)
  const end = toCalendarDate(newEndDate)
  const dueDates: Date[] = []
  for (let month = 1; dueDates.length < MAX_RENT_CHARGES_PER_CONTRACT; month += 1) {
    const next = dueDateInMonth(dueDay, last.getUTCFullYear(), last.getUTCMonth() + month)
    if (next > end) break
    dueDates.push(next)
  }
  return dueDates
}
