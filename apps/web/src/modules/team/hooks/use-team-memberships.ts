import { queryDomainKeys, tenantDomainKey } from '@shared/config/query-domains'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useTenantSessionScope } from '@shared/hooks/use-tenant-session-scope'

import { teamQueryKeys } from '../config/team-query-keys'
import { teamService } from '../services/team-service'

export function useTeamMembershipRequests(enabled = true) {
  const scope = useTenantSessionScope()
  return useQuery({
    queryKey: teamQueryKeys.membershipRequests(scope.tenantId, scope.actorKey),
    queryFn: () => teamService.membershipRequests(),
    enabled: enabled && scope.enabled && scope.role === 'OWNER',
  })
}

function useMembershipDecision<TResult>(decide: (userId: string) => Promise<TResult>) {
  const client = useQueryClient()
  const scope = useTenantSessionScope()
  return useMutation({
    mutationFn: decide,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: tenantDomainKey('teamMemberships', scope.tenantId) }),
        client.invalidateQueries({ queryKey: queryDomainKeys.team }),
        client.invalidateQueries({ queryKey: tenantDomainKey('auth', scope.tenantId) }),
      ]),
  })
}

export function useApproveTeamMembership() {
  return useMembershipDecision((userId: string) => teamService.approveMembership(userId))
}

export function useRejectTeamMembership() {
  return useMembershipDecision((userId: string) => teamService.rejectMembership(userId))
}
