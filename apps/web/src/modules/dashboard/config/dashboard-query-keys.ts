import { queryDomainKeys } from '@shared/config/query-domains'
export const dashboardQueryKeys = {
  all: queryDomainKeys.dashboard,
  overview: (tenantId: string, userId: string) =>
    [...dashboardQueryKeys.all, tenantId, userId, 'overview'] as const,
  agencyOverview: (tenantId: string) =>
    [...dashboardQueryKeys.all, tenantId, 'agency-overview'] as const,
  tenantPlan: (tenantId: string) => [...dashboardQueryKeys.all, tenantId, 'tenant-plan'] as const,
  tenantPlanOptions: (tenantId: string) =>
    [...dashboardQueryKeys.all, tenantId, 'tenant-plan-options'] as const,
  tenantSubscription: (tenantId: string) =>
    [...dashboardQueryKeys.all, tenantId, 'tenant-subscription'] as const,
  tenantAccess: (tenantId: string) =>
    [...dashboardQueryKeys.all, tenantId, 'tenant-access'] as const,
  agencyOnboarding: (tenantId: string) =>
    [...dashboardQueryKeys.all, tenantId, 'agency-onboarding'] as const,
}
