import type { TenantAccount, TenantStatus } from './tenant-account'

export type TenantStatusChangeReason = 'TRIAL_ENDED' | 'NONPAYMENT' | 'PAYMENT_RECEIVED'

export interface NewTenantStatusChange {
  fromStatus: TenantStatus
  toStatus: TenantStatus
  changedAt: Date
  changedById: string | null
  reason?: TenantStatusChangeReason
}

export interface BillingExemptChange {
  changedAt: Date
  changedById: string | null
}

export interface TenantAccountUpdate {
  expected: Pick<TenantAccount, 'accountType' | 'status' | 'billingExempt'>
  account: TenantAccount
  statusChange: NewTenantStatusChange | null
  billingExemptChange: BillingExemptChange | null
}

export interface LatestTenantStatusChange {
  toStatus: TenantStatus
  reason: TenantStatusChangeReason | null
}
