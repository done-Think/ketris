export const ACCESS_PAYMENT_DESCRIPTION = 'Ketris - 1 mês de acesso'

export const GATEWAY_PAYMENT_PAYER_NAME = 'Pagamento Asaas'

export const PAID_EVENTS: ReadonlySet<string> = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'])

export function paidPaymentId(event: {
  event: string
  payment?: { id: string } | null
}): string | null {
  if (!PAID_EVENTS.has(event.event)) return null
  return event.payment?.id ?? null
}
