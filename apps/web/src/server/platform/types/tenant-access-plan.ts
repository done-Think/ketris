import type { AppLocale } from '@/i18n/types/locale.types'
import type { UserRole } from '@server/auth/domain/user.entity'

import type {
  AccessPaymentCheckout,
  AccessPaymentPix,
} from '../application/ports/access-payment-gateway.port'
import type {
  AccessPayer,
  AccessPaymentCreation,
} from '../application/ports/tenant-access-payment-repository.port'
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
  pendingValue: number | null
  pendingDueDate: Date | null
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

export interface CompleteAccessPayer extends AccessPayer {
  email: string
  cpfCnpj: string
}

export interface AccessChargeRequest {
  tenantId: string
  payer: CompleteAccessPayer
  value: number
  dueDate: Date
}

export interface CreatedAccessCharge {
  paymentId: string
  url: string
  creation: AccessPaymentCreation
}

export interface AccessBillingRunResult {
  chargesCreated: number
  chargesCanceled: number
  emailsSent: number
}

export interface AccessChargeEmailInput {
  locale: AppLocale
  name: string
  value: number
  dueDate: Date
  planUrl: string
}
