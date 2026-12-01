import { queryDomainKeys } from '@shared/config/query-domains'
export const teamQueryKeys = {
  all: (scope: string) => [...queryDomainKeys.team, scope] as const,
  membershipRequests: (tenantId: string | undefined, actorKey: readonly string[]) =>
    [...queryDomainKeys.teamMemberships, tenantId, ...actorKey] as const,
  overview: (scope: string) => [...teamQueryKeys.all(scope), 'overview'] as const,
  goals: (scope: string, memberId: string) =>
    [...teamQueryKeys.all(scope), 'goals', memberId] as const,
  invitation: (token: string) => ['team-invitation', token] as const,
}
