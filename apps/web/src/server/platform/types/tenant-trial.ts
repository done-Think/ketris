import type { TenantStatus } from './tenant-account'

export interface TenantTrial {
  status: TenantStatus
  trialEndsAt: Date | null
  accessUntil: Date | null
  billingExempt: boolean
}

export interface GetTenantAccessInput {
  actorTenantId: string
}

export interface TenantAccess {
  trialEndsAt: Date | null
  trialExpired: boolean
  suspended: boolean
  accessUntil: Date | null
}
