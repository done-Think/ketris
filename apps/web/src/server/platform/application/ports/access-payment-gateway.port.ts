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

export interface AccessPaymentGateway {
  findOrCreateCustomer(payer: AccessPayer): Promise<string>
  createPayment(input: NewAccessPayment): Promise<CreatedAccessPayment>
  isPaymentOpen(paymentId: string): Promise<boolean>
  getPix(paymentId: string): Promise<AccessPaymentPix>
  getCheckout(paymentId: string): Promise<AccessPaymentCheckout>
  cancelPayment(paymentId: string): Promise<void>
}
