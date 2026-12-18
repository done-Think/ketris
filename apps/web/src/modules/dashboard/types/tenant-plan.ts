import type { components } from '@shared/types/generated/api'

import type { TranslationKey } from '@/i18n/types/messages.types'

export type ApiTenantPlanResponse = components['schemas']['TenantPlanResponse']

export type ApiTenantPlan = ApiTenantPlanResponse['plan']

export type ApiPlanCapacity = components['schemas']['PlanCapacity']

export type PlanUsageAlertProps = {
  capacity: ApiPlanCapacity
}

export type TenantPlanField = {
  label: string
  value: string
}

export type BuildTenantPlanFieldsParams = {
  plan: ApiTenantPlan
  t: (key: TranslationKey<'dashboard.plan'>, values?: Record<string, string | number>) => string
  money: (value: number) => string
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
  subscription: ApiTenantSubscription
  isSubscribing: boolean
  onSubscribe: (paymentMethod: SubscriptionPaymentMethod) => void
}

export type TenantSubscriptionStatusProps = {
  subscription: ApiTenantSubscription
  returnPropertyId?: string | null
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

export type TenantPlanSummaryStatus = 'ACTIVE' | 'PENDING' | 'OFFLINE'

export type SubscriptionActivationDialogProps = {
  open: boolean
  onClose: () => void
}

export type SubscriptionStartErrorProps = {
  error: unknown
}
