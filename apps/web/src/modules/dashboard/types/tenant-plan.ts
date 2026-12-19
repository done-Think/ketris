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

export type TrialExpiredPlanSummaryProps = {
  plan: ApiTenantPlan
}
