import type { components } from '@shared/types/generated/api'

import type { ApiTenantAccess } from './tenant-access'

export type ApiTenantPlanResponse = components['schemas']['TenantPlanResponse']

export type ApiTenantPlan = ApiTenantPlanResponse['plan']

export type ApiPlanCapacity = components['schemas']['PlanCapacity']

export type PlanUsageAlertProps = {
  capacity: ApiPlanCapacity
}

export type ApiTenantPlanOptionsResponse = components['schemas']['TenantPlanOptionsResponse']

export type ApiTenantPlanOption = ApiTenantPlanOptionsResponse['plans'][number]

export type ApiTenantSubscriptionResponse = components['schemas']['TenantAccessPlanResponse']

export type ApiTenantSubscription = ApiTenantSubscriptionResponse['accessPlan']

export type ApiStartTenantSubscriptionResponse = components['schemas']['StartAccessPaymentResponse']

export type ApiSubscriptionPix = components['schemas']['AccessPaymentPix']

export type ApiSubscriptionCardCheckout = components['schemas']['AccessPaymentCheckout']

export type SubscriptionPaymentMethod =
  components['schemas']['StartAccessPaymentRequest']['paymentMethod']

export type TenantPlanOptionsProps = {
  plans: ApiTenantPlanOption[]
}

export type TenantPlanOverviewProps = {
  plan: ApiTenantPlan
  subscription: ApiTenantSubscription
  access?: ApiTenantAccess
  returnPropertyId: string | null
  onPay: () => void
}

export type TenantSubscriptionStatusProps = {
  subscription: ApiTenantSubscription
}

export type PendingChargeNoticeProps = {
  subscription: ApiTenantSubscription
}

export type SubscriptionPixPanelProps = {
  pix: ApiSubscriptionPix | null
}

export type SubscriptionCardPanelProps = {
  checkout: ApiSubscriptionCardCheckout | null
}

export type SubscriptionPaymentPanelProps = {
  paymentMethod: SubscriptionPaymentMethod
  started: ApiStartTenantSubscriptionResponse
}

export type TenantPlanState = 'EXEMPT' | 'TRIAL' | 'ACTIVE' | 'EXPIRING' | 'OVERDUE'

export type TenantPlanStateParams = {
  billingExempt: boolean
  subscription: ApiTenantSubscription
  access?: ApiTenantAccess
  now?: Date
}

export type OverdueReason = 'EXPIRED' | 'TRIAL_ENDED' | 'MANUAL'

export type OverdueReasonParams = {
  accessUntil: string | null
  access?: ApiTenantAccess
  now?: Date
}

export type TenantPlanHeroProps = {
  state: TenantPlanState
  day: string | null
  reason?: OverdueReason
}

export type AccessPaymentDialogProps = {
  open: boolean
  onClose: () => void
}

export type SubscriptionStartErrorProps = {
  error: unknown
}

export type TrialExpiredPlanSummaryProps = {
  plan: ApiTenantPlan
  hideTitle?: boolean
  chargedPrice?: number
}

export type AccessPlanQueryOptions = {
  pollPendingPayment?: boolean
}
