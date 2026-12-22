import { digitsOnly } from '@shared/lib/utils/digits'

import type { SubscriptionPayerRecord } from '../application/ports/tenant-subscription-repository.port'
import type { SubscriptionPayer } from '../application/ports/subscription-gateway.port'
import type { TenantStatus } from '../types/tenant-account'
import type { SubscriptionPaymentEvent } from '../types/tenant-subscription'

export function hasActiveSubscription(status: TenantStatus): boolean {
  return status === 'ACTIVE'
}

export const SUBSCRIPTION_DESCRIPTION = 'Assinatura mensal do Ketris'

export const GATEWAY_PAYMENT_PAYER_NAME = 'Pagamento Asaas'

const PAID_EVENTS: ReadonlySet<string> = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'])

export function paidSubscriptionId(event: SubscriptionPaymentEvent): string | null {
  if (!PAID_EVENTS.has(event.event)) return null
  return event.payment?.subscription || null
}

export function toSubscriptionPayer(record: SubscriptionPayerRecord): SubscriptionPayer | null {
  const document = [record.tenantCnpj, record.ownerCnpj, record.ownerCpf]
    .map((value) => (value ? digitsOnly(value) : ''))
    .find((value) => value.length > 0)
  if (!document || !record.ownerEmail) return null
  return { name: record.tenantName, email: record.ownerEmail, cpfCnpj: document }
}
