import type { AccessPaymentEventPayment } from '../types/tenant-access-plan'

export const ACCESS_PAYMENT_DESCRIPTION = 'Ketris - 1 mês de acesso'

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/
const BRASILIA_SAFE_HOUR_UTC = 12

export const PAID_EVENTS: ReadonlySet<string> = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'])

export function paidPaymentId(event: {
  event: string
  payment?: { id: string } | null
}): string | null {
  if (!PAID_EVENTS.has(event.event)) return null
  return event.payment?.id ?? null
}

function dateOnlyAtNoonUtc(value: string | null | undefined): Date | null {
  const match = value ? DATE_ONLY.exec(value) : null
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, BRASILIA_SAFE_HOUR_UTC))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}

export function gatewayPaymentDate(payment: AccessPaymentEventPayment): Date | null {
  return (
    dateOnlyAtNoonUtc(payment.clientPaymentDate) ??
    dateOnlyAtNoonUtc(payment.paymentDate) ??
    dateOnlyAtNoonUtc(payment.confirmedDate)
  )
}
