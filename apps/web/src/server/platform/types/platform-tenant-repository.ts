import type { TenantStatus } from './tenant-account'

export type TenantStatusChangeReason = 'TRIAL_ENDED' | 'NONPAYMENT' | 'PAYMENT_RECEIVED'

export interface NewTenantStatusChange {
  fromStatus: TenantStatus
  toStatus: TenantStatus
  changedAt: Date
  changedById: string | null
  reason?: TenantStatusChangeReason
}
