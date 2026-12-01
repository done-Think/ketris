import type { QueryScope } from '@shared/hooks/use-query-scope'
import { queryDomainKeys } from '@shared/config/query-domains'
export const teamQueryKeys = {
  all: (scope: QueryScope) => [...queryDomainKeys.team, ...scope] as const,
  membershipRequests: (tenantId: string | undefined, actorKey: readonly string[]) =>
    [...queryDomainKeys.teamMemberships, tenantId, ...actorKey] as const,
  overview: (scope: QueryScope) => [...teamQueryKeys.all(scope), 'overview'] as const,
  goals: (scope: QueryScope, memberId: string) =>
    [...teamQueryKeys.all(scope), 'goals', memberId] as const,
  invitation: (token: string) => ['team-invitation', token] as const,
}
