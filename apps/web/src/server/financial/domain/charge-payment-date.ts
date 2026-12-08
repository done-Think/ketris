import { calendarDateInTimeZone } from '@server/shared/time-zone-calendar'

export function isFuturePaymentDate(paymentDate: string, now: Date = new Date()): boolean {
  return paymentDate > calendarDateInTimeZone(now).toISOString().slice(0, 10)
}
