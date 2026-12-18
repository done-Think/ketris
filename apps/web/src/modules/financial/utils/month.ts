import { calendarMonthInTimeZone } from '@shared/contracts/time/time-zone-calendar'

function keyOf(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function monthKey(date: Date): string {
  const { year, month } = calendarMonthInTimeZone(date)
  return keyOf(year, month)
}

export function recentMonths(fromMonth: string, count: number): string[] {
  const year = Number(fromMonth.slice(0, 4))
  const monthIndex = Number(fromMonth.slice(5, 7)) - 1
  return Array.from({ length: count }, (_, index) => keyOf(year, monthIndex - index))
}

export function recentYears(fromMonth: string, count: number): number[] {
  const year = Number(fromMonth.slice(0, 4))
  return Array.from({ length: count }, (_, index) => year - index)
}

export function monthDate(month: string): Date {
  return new Date(`${month}-01T12:00:00Z`)
}

export function calendarDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00Z`)
}
