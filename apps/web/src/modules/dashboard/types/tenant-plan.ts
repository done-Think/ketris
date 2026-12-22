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

export type ApiTenantSubscriptionResponse = components['schemas']['TenantSubscriptionResponse']

export type ApiTenantSubscription = ApiTenantSubscriptionResponse['subscription']

export type ApiStartTenantSubscriptionResponse =
  components['schemas']['StartTenantSubscriptionResponse']

export type ApiSubscriptionPix = components['schemas']['SubscriptionPix']

export type ApiSubscriptionCardCheckout = components['schemas']['SubscriptionCardCheckout']

export type SubscriptionPaymentMethod =
  components['schemas']['StartTenantSubscriptionRequest']['paymentMethod']

export type TenantPlanOptionsProps = {
  plans: ApiTenantPlanOption[]
}

export type TenantPlanOverviewProps = {
  plan: ApiTenantPlan
  subscription: ApiTenantSubscription
  access?: ApiTenantAccess
  returnPropertyId: string | null
  isSubscribing: boolean
  onSubscribe: (paymentMethod: SubscriptionPaymentMethod) => void
}

export type TenantSubscriptionStatusProps = {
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

export type TenantPlanState =
  'EXEMPT' | 'ACTIVE' | 'OVERDUE' | 'PENDING' | 'TRIAL' | 'EXPIRED' | 'REQUIRED'

export type TenantPlanStateParams = {
  billingExempt: boolean
  subscription: ApiTenantSubscription
  access?: ApiTenantAccess
}

export type TenantPlanHeroProps = {
  state: TenantPlanState
  trialEndsAt?: string | null
}

export type SubscriptionActivationDialogProps = {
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
