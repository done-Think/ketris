import { queryDomainKeys, tenantDomainKey } from '@shared/config/query-domains'
import { useTenantSessionScope } from '@shared/hooks/use-tenant-session-scope'
import { useQueryClient } from '@tanstack/react-query'
import { contractsQueryKeys } from '../config/query-keys'

export function useInvalidateContracts() {
  const scope = useTenantSessionScope()
  const tenantId = scope.tenantId
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: contractsQueryKeys.tenant(tenantId) }),
      client.invalidateQueries({ queryKey: queryDomainKeys.properties }),
      client.invalidateQueries({ queryKey: tenantDomainKey('crmOpportunities', tenantId) }),
      client.invalidateQueries({ queryKey: queryDomainKeys.crmProperties }),
      client.invalidateQueries({ queryKey: tenantDomainKey('financial', tenantId) }),
      // Agenda keys are ['agenda', 'events', tenantId, ...]: the old ['agenda', tenantId] matched none.
      client.invalidateQueries({ queryKey: queryDomainKeys.agenda }),
      client.invalidateQueries({ queryKey: tenantDomainKey('maintenance', tenantId) }),
    ])
}
