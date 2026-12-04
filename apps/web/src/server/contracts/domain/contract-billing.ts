import { calendarDateInTimeZone } from '@server/shared/time-zone-calendar'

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
