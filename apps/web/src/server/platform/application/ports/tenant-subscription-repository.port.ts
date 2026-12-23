import type { TenantAccountType } from '../../types/tenant-account'
import type { TenantSubscriptionStatus } from '../../types/tenant-subscription'

export interface StoredTenantSubscription {
  tenantId: string
  accountType: TenantAccountType
  monthlyPrice: number
  gatewayCustomerId: string
  gatewaySubscriptionId: string
  status: TenantSubscriptionStatus
  activatedAt: Date | null
}

export type NewTenantSubscription = Omit<StoredTenantSubscription, 'status' | 'activatedAt'>

export interface SubscriptionPayerRecord {
  tenantName: string
  tenantCnpj: string | null
  ownerEmail: string | null
  ownerCpf: string | null
  ownerCnpj: string | null
}

export interface TenantSubscriptionRepository {
  findByTenant(tenantId: string): Promise<StoredTenantSubscription | null>
  findByGatewaySubscriptionId(subscriptionId: string): Promise<StoredTenantSubscription | null>
  findPayer(tenantId: string): Promise<SubscriptionPayerRecord | null>
  findSubscribedTenantIds(): Promise<Set<string>>
  create(subscription: NewTenantSubscription): Promise<StoredTenantSubscription | null>
  replace(subscription: NewTenantSubscription): Promise<StoredTenantSubscription>
  activate(tenantId: string, activatedAt: Date, gatewayPaymentId: string): Promise<boolean>
}
