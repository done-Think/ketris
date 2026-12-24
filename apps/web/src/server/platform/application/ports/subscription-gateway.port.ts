import type { SubscriptionPaymentMethod } from '../../types/tenant-subscription'

export interface SubscriptionPayer {
  name: string
  email: string
  cpfCnpj: string
}

export interface NewMonthlySubscription {
  tenantId: string
  payer: SubscriptionPayer
  value: number
  firstDueDate: string
  description: string
  paymentMethod: SubscriptionPaymentMethod
}

export interface SubscriptionChanges {
  paymentMethod: SubscriptionPaymentMethod
  value: number
}

export interface CreatedMonthlySubscription {
  customerId: string
  subscriptionId: string
}

export interface SubscriptionPix {
  paymentId: string
  value: number
  dueDate: string
  encodedImage: string
  payload: string
  expirationDate: string
}

export interface SubscriptionCardCheckout {
  paymentId: string
  value: number
  dueDate: string
  url: string
}

export interface SubscriptionGateway {
  createMonthlySubscription(input: NewMonthlySubscription): Promise<CreatedMonthlySubscription>
  isSubscriptionOpen(subscriptionId: string): Promise<boolean>
  updateSubscription(subscriptionId: string, changes: SubscriptionChanges): Promise<void>
  findOpenPix(subscriptionId: string): Promise<SubscriptionPix | null>
  findOpenCardCheckout(subscriptionId: string): Promise<SubscriptionCardCheckout | null>
}
