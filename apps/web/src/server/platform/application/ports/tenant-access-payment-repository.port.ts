import type { PaidAccessPeriod } from '../../domain/prepaid-access'

export interface StoredAccessPayment {
  gatewayPaymentId: string
  tenantId: string
  gatewayCustomerId: string
  value: number
  status: 'PENDING' | 'PAID' | 'CANCELED'
  createdAt: Date
}

export interface AccessPayer {
  name: string
  email: string | null
  cpfCnpj: string | null
}

export type AccessPaymentCreation = 'CREATED' | 'ALREADY_PENDING'

export interface TenantAccessPaymentRepository {
  findPending(tenantId: string): Promise<StoredAccessPayment | null>
  findByGatewayPaymentId(gatewayPaymentId: string): Promise<StoredAccessPayment | null>
  findPayer(tenantId: string): Promise<AccessPayer | null>
  findCustomerId(tenantId: string): Promise<string | null>
  create(payment: Omit<StoredAccessPayment, 'status' | 'createdAt'>): Promise<AccessPaymentCreation>
  cancel(gatewayPaymentId: string): Promise<void>
  markPaid(input: {
    gatewayPaymentId: string
    paidAt: Date
    paymentMethod: string | null
  }): Promise<PaidAccessPeriod | null>
}
