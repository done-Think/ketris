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

export type AccessPaymentState = 'OPEN' | 'PAID' | 'IN_ANALYSIS' | 'CLOSED'

export interface AccessPaymentStatus {
  state: AccessPaymentState
  paidAt: Date | null
  paymentMethod: string | null
}

export interface AccessPaymentGateway {
  findOrCreateCustomer(payer: AccessPayer): Promise<string>
  createPayment(input: NewAccessPayment): Promise<CreatedAccessPayment>
  paymentState(paymentId: string): Promise<AccessPaymentStatus>
  getPix(paymentId: string): Promise<AccessPaymentPix>
  getCheckout(paymentId: string): Promise<AccessPaymentCheckout>
  cancelPayment(paymentId: string): Promise<void>
}
