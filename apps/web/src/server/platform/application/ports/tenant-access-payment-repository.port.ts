import type { PaidAccessPeriod } from '../../domain/prepaid-access'
import type { TenantAccountType, TenantStatus } from '../../types/tenant-account'

export interface StoredAccessPayment {
  gatewayPaymentId: string
  tenantId: string
  gatewayCustomerId: string
  value: number
  status: 'PENDING' | 'PAID' | 'CANCELED'
  dueDate: Date | null
  createdAt: Date
}

export interface AccessPayer {
  name: string
  email: string | null
  cpfCnpj: string | null
  locale: string | null
}

export interface AccessChargeCandidate {
  id: string
  slug: string
  accountType: TenantAccountType
  status: TenantStatus
  accessUntil: Date | null
  trialEndsAt: Date | null
  billingExempt: boolean
}

export type AccessPaymentCreation = 'CREATED' | 'ALREADY_PENDING'

export interface TenantAccessPaymentRepository {
  findPending(tenantId: string): Promise<StoredAccessPayment | null>
  findByGatewayPaymentId(gatewayPaymentId: string): Promise<StoredAccessPayment | null>
  findPayer(tenantId: string): Promise<AccessPayer | null>
  findCustomerId(tenantId: string): Promise<string | null>
  create(payment: Omit<StoredAccessPayment, 'status' | 'createdAt'>): Promise<AccessPaymentCreation>
  cancel(gatewayPaymentId: string): Promise<void>
  findChargeCandidates(): Promise<AccessChargeCandidate[]>
  findExpiredPending(today: Date): Promise<StoredAccessPayment[]>
  markPaid(input: {
    gatewayPaymentId: string
    paidAt: Date
    paymentMethod: string | null
  }): Promise<PaidAccessPeriod | null>
}
