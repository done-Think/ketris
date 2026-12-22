import { queryDomainKeys } from '@shared/config/query-domains'
import type { QueryScope } from '@shared/hooks/use-query-scope'
import type { ChargeListFilters } from '../types/service'

function normalizeFilters(filters: ChargeListFilters) {
  return {
    type: filters.type ?? null,
    status: filters.status ?? null,
    dueMonth: filters.dueMonth ?? null,
    search: filters.search ?? null,
    page: filters.page ?? null,
    pageSize: filters.pageSize ?? null,
  }
}

export const financialQueryKeys = {
  all: queryDomainKeys.financial,
  tenant: (tenantId: string) => [...financialQueryKeys.all, tenantId] as const,
  charges: (tenantId: string) => [...financialQueryKeys.tenant(tenantId), 'charges'] as const,
  chargesList: (tenantId: string, scope: QueryScope, filters: ChargeListFilters) =>
    [...financialQueryKeys.charges(tenantId), 'list', ...scope, normalizeFilters(filters)] as const,
  contractCharges: (tenantId: string, scope: QueryScope, contractId: string) =>
    [...financialQueryKeys.charges(tenantId), 'contract', ...scope, contractId] as const,
  chargeDetail: (tenantId: string, scope: QueryScope, chargeId: string) =>
    [...financialQueryKeys.charges(tenantId), 'detail', ...scope, chargeId] as const,
  chargeHistory: (tenantId: string, scope: QueryScope, chargeId: string) =>
    [...financialQueryKeys.charges(tenantId), 'history', ...scope, chargeId] as const,
  summary: (tenantId: string, scope: QueryScope, month: string | null) =>
    [...financialQueryKeys.tenant(tenantId), 'summary', ...scope, month] as const,
  ownerStatement: (tenantId: string, scope: QueryScope, month: string) =>
    [...financialQueryKeys.tenant(tenantId), 'ownerStatement', ...scope, month] as const,
  lateFeeSettings: (tenantId: string) =>
    [...financialQueryKeys.tenant(tenantId), 'lateFeeSettings'] as const,
}
