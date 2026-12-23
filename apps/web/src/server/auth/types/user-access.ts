export type TenantAccessStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'BLOCKED' | 'CANCELED'

export type TenantAccountType = 'INDIVIDUAL' | 'BROKER' | 'AGENCY'

export interface UserAccessState {
  tenantAccountType?: TenantAccountType
  /** CNPJ, digits only, of the company that owns the tenant. */
  tenantCnpj?: string | null
  tenantName?: string
  tenantSlug?: string
  tenantStatus?: TenantAccessStatus
  tenantTrialEndsAt?: Date | null
  tenantAccessUntil?: Date | null
  tenantBillingExempt?: boolean
  emailVerifiedAt?: Date | null
  sessionVersion?: number
}
