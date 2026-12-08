import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

const yearsBack = 5
const yearsAhead = 10

function shiftYears(day: Date, years: number) {
  const shifted = new Date(day)
  shifted.setUTCFullYear(shifted.getUTCFullYear() + years)
  return shifted.toISOString().slice(0, 10)
}

export function isDueDateInRange(dueDate: string, now: Date = new Date()): boolean {
  const today = calendarDateInTimeZone(now)
  return dueDate >= shiftYears(today, -yearsBack) && dueDate <= shiftYears(today, yearsAhead)
}
