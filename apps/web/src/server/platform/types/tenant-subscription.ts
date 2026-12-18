import type { UserRole } from '@server/auth/domain/user.entity'

import type {
  SubscriptionCardCheckout,
  SubscriptionPix,
} from '../application/ports/subscription-gateway.port'
import type { TenantAccountType } from './tenant-account'
import type { PlanUsageUnit } from './platform-plan'

export type TenantSubscriptionStatus = 'PENDING' | 'ACTIVE'

export interface TenantSubscriptionActor {
  actorTenantId: string
  actorRole: UserRole
}

export type SubscriptionPaymentMethod = 'PIX' | 'CREDIT_CARD'

export interface StartTenantSubscriptionInput extends TenantSubscriptionActor {
  paymentMethod: SubscriptionPaymentMethod
}

export interface TenantPlanOption {
  accountType: TenantAccountType
  usageUnit: PlanUsageUnit
  monthlyPrice: number
  includedUnits: number
  extraUnitPrice: number
  current: boolean
}

export interface TenantSubscriptionState {
  active: boolean
  status: TenantSubscriptionStatus | 'NONE'
  monthlyPrice: number | null
  paymentAvailable: boolean
}

export interface StartedTenantSubscription {
  subscription: TenantSubscriptionState
  pix: SubscriptionPix | null
  cardCheckout: SubscriptionCardCheckout | null
}

export interface SubscriptionPaymentEvent {
  event: string
  payment?: { id: string; subscription?: string | null } | null
}

export type SubscriptionWebhookOutcome = 'ACTIVATED' | 'IGNORED'
