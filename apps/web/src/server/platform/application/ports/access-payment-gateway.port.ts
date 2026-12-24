import type { AccessPayer } from './tenant-access-payment-repository.port'

export interface AccessPaymentPix {
  paymentId: string
  value: number
  dueDate: string
  encodedImage: string
  payload: string
  expirationDate: string
}

export interface AccessPaymentCheckout {
  paymentId: string
  value: number
  dueDate: string
  url: string
}

export interface CreatedAccessPayment {
  paymentId: string
  value: number
  dueDate: string
  url: string
}

export interface NewAccessPayment {
  customerId: string
  value: number
  dueDate: string
  tenantId: string
}

export type AccessBillingType = 'PIX' | 'CREDIT_CARD'

export type AccessPaymentState = 'OPEN' | 'PAID' | 'IN_ANALYSIS' | 'CLOSED'

export interface AccessPaymentStatus {
  state: AccessPaymentState
  paidAt: Date | null
  paymentMethod: string | null
}

export interface AccessPaymentGateway {
  findOrCreateCustomer(payer: AccessPayer, knownCustomerId?: string | null): Promise<string>
  createPayment(input: NewAccessPayment): Promise<CreatedAccessPayment>
  paymentState(paymentId: string): Promise<AccessPaymentStatus>
  switchToPix(paymentId: string): Promise<AccessPaymentPix>
  setBillingType(paymentId: string, billingType: AccessBillingType): Promise<AccessPaymentCheckout>
  cancelPayment(paymentId: string): Promise<void>
}
