import type { UserRole } from '@server/auth/domain/user.entity'

import type {
  AccessPaymentCheckout,
  AccessPaymentPix,
} from '../application/ports/access-payment-gateway.port'
import type { TenantAccountType } from './tenant-account'
import type { PlanUsageUnit } from './platform-plan'

export interface TenantAccessActor {
  actorTenantId: string
  actorRole: UserRole
}

export type AccessPaymentMethod = 'PIX' | 'CREDIT_CARD'

export interface StartAccessPaymentInput extends TenantAccessActor {
  paymentMethod: AccessPaymentMethod
}

export interface TenantPlanOption {
  accountType: TenantAccountType
  usageUnit: PlanUsageUnit
  monthlyPrice: number
  includedUnits: number
  extraUnitPrice: number
  current: boolean
}

export interface TenantAccessPlan {
  accessUntil: Date | null
  hasAccess: boolean
  billingExempt: boolean
  monthlyPrice: number
  paymentAvailable: boolean
  pendingPaymentId: string | null
}

export interface StartedAccessPayment {
  pix: AccessPaymentPix | null
  cardCheckout: AccessPaymentCheckout | null
}

export interface AccessPaymentEventPayment {
  id: string
  billingType?: string | null
  clientPaymentDate?: string | null
  paymentDate?: string | null
  confirmedDate?: string | null
}

export interface AccessPaymentEvent {
  event: string
  payment?: AccessPaymentEventPayment | null
}
