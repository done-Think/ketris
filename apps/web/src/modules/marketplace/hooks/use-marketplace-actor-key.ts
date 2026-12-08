import { useQueryScope, type QueryScope } from '@shared/hooks/use-query-scope'

/** Scope of the signed-in actor for marketplace data (tenant, user, role), as separate segments. */
export function useMarketplaceActorKey(): QueryScope {
  return useQueryScope().scope
}
