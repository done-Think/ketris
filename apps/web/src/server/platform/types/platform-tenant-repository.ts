import type { TenantAccount, TenantStatus } from './tenant-account'

export type TenantStatusChangeReason = 'TRIAL_ENDED' | 'NONPAYMENT' | 'PAYMENT_RECEIVED'

export interface NewTenantStatusChange {
  fromStatus: TenantStatus
  toStatus: TenantStatus
  changedAt: Date
  changedById: string | null
  reason?: TenantStatusChangeReason
}

export interface TenantAccountUpdate {
  expected: Pick<TenantAccount, 'accountType' | 'status'>
  account: TenantAccount
  statusChange: NewTenantStatusChange | null
}

export interface LatestTenantStatusChange {
  toStatus: TenantStatus
  reason: TenantStatusChangeReason | null
}
