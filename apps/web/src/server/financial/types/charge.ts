import type { $Enums } from '@prisma/client'

export type ChargeType = 'RECEIVABLE' | 'PAYABLE'

export type StoredChargeStatus = $Enums.ChargeStatus

export type ChargeStatus = StoredChargeStatus | 'OVERDUE'

export type NewChargeStatus = Extract<StoredChargeStatus, 'PENDING' | 'SCHEDULED'>

export type ChargeAuditAction =
  | 'CREATED'
  | 'UPDATED'
  | 'PAYMENT_REGISTERED'
  | 'PAYMENT_REVERSED'
  | 'CANCELLED'
  | 'DELETED'
  | 'LATE_FEES_WAIVED'

export type ChargeAuditActorType = 'USER' | 'SYSTEM'

export type ChargeEditableField = 'description' | 'type' | 'amount' | 'dueDate'

export type ChargeExportLocale = 'pt-BR' | 'en-US' | 'es-ES'
