import { queryDomainKeys } from '@shared/config/query-domains'
import type { ContractListFilters } from '../types/service'

export const contractsQueryKeys = {
  all: queryDomainKeys.contracts,
  tenant: (tenantId: string | undefined | undefined) =>
    [...queryDomainKeys.contracts, tenantId] as const,
  actor: (tenantId: string | undefined | undefined, userId?: string, role?: string) =>
    [...queryDomainKeys.contracts, tenantId, userId ?? null, role ?? null] as const,
  list: (
    tenantId: string | undefined | undefined,
    userId: string | undefined,
    role: string | undefined,
    filters: ContractListFilters,
  ) => [...contractsQueryKeys.actor(tenantId, userId, role), 'list', filters] as const,
  detail: (
    tenantId: string | undefined | undefined,
    userId: string | undefined,
    role: string | undefined,
    contractId: string,
  ) => [...contractsQueryKeys.actor(tenantId, userId, role), 'detail', contractId] as const,
  review: (
    tenantId: string | undefined | undefined,
    userId: string | undefined,
    role: string | undefined,
    contractId: string,
  ) => [...contractsQueryKeys.actor(tenantId, userId, role), 'review', contractId] as const,
  reviewPrompts: (
    tenantId: string | undefined | undefined,
    userId: string | undefined,
    role: string | undefined,
  ) => [...contractsQueryKeys.actor(tenantId, userId, role), 'reviewPrompts'] as const,
}
