import type { components } from '@shared/types/generated/api'

export type ApiTenantPlanResponse = components['schemas']['TenantPlanResponse']

export type ApiTenantPlan = ApiTenantPlanResponse['plan']

export type ApiPlanCapacity = components['schemas']['PlanCapacity']

export type PlanUsageAlertProps = {
  capacity: ApiPlanCapacity
}
