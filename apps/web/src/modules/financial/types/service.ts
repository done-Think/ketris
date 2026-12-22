import type { components, paths } from '@shared/types/generated/api'
export type ApiChargeType = components['schemas']['Charge']['type']

export type ApiChargeStatus = components['schemas']['Charge']['status']

export type ApiNewChargeStatus = components['schemas']['CreateChargeRequest']['status']

export type ApiChargeAuditAction = components['schemas']['ChargeAuditEvent']['action']

export type ApiCharge = components['schemas']['Charge']

export type ApiChargeListItem = components['schemas']['ChargeListItem']

export type ApiChargeLateFees = NonNullable<components['schemas']['ChargeLateFees']>

export type ApiChargeStatusCounts = components['schemas']['ChargeStatusCounts']

export type ChargeListFilters = NonNullable<
  paths['/financial/charges']['get']['parameters']['query']
>

export type CreateChargePayload = components['schemas']['CreateChargeRequest']

export type UpdateChargePayload = components['schemas']['UpdateChargeRequest']

export type RegisterChargePaymentPayload = components['schemas']['RegisterChargePaymentRequest']

export type ChargeReasonPayload = components['schemas']['ChargeReasonRequest']

export type WaiveChargeLateFeesPayload = components['schemas']['WaiveChargeLateFeesRequest']

export type ListChargesResponse = components['schemas']['ChargesResponse']

export type ChargeResponse = components['schemas']['ChargeResponse']

export type ApiChargeAuditEvent = components['schemas']['ChargeAuditEvent']

export type ChargeHistoryResponse = components['schemas']['ChargeHistoryResponse']

export type ChargeReceiptUploadAuthorization = components['schemas']['ChargeReceiptUploadResponse']

export type ChargeReceiptDownload = components['schemas']['ChargeReceiptDownloadResponse']

export type FinancialMonthlyTotal = components['schemas']['FinancialMonthlyTotal']

export type FinancialUpcomingCharge = components['schemas']['FinancialUpcomingCharge']

export type FinancialSummary = components['schemas']['FinancialSummary']

export type ApiOwnerStatement = components['schemas']['OwnerStatement']

export type ApiOwnerStatementProperty = components['schemas']['OwnerStatementProperty']

export type ApiLateFeeSettings = components['schemas']['LateFeeSettings']

export type UpdateLateFeeSettingsPayload = components['schemas']['UpdateLateFeeSettingsRequest']
