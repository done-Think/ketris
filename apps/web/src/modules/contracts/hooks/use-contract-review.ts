import { useTenantSessionScope } from '@shared/hooks/use-tenant-session-scope'
import { resolveAccessProfile } from '@shared/lib/auth/access-policy'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { contractsQueryKeys } from '../config/query-keys'
import { contractsService } from '../services/contracts-service'
import type { SaveContractReviewVariables } from '../types/contract-review'
import { canReviewContracts } from '../utils/contract-review'

export function useContractReview(contractId: string) {
  const scope = useTenantSessionScope()
  return useQuery({
    queryKey: contractsQueryKeys.review(scope.tenantId, scope.userId, scope.role, contractId),
    queryFn: () => contractsService.getReview(contractId),
    enabled:
      scope.enabled &&
      canReviewContracts(resolveAccessProfile(scope.role, scope.session?.accountType)) &&
      Boolean(contractId),
  })
}

export function useContractReviewPrompts() {
  const scope = useTenantSessionScope()
  return useQuery({
    queryKey: contractsQueryKeys.reviewPrompts(scope.tenantId, scope.userId, scope.role),
    queryFn: () => contractsService.reviewPrompts(),
    enabled:
      scope.enabled &&
      canReviewContracts(resolveAccessProfile(scope.role, scope.session?.accountType)),
  })
}

export function useSaveContractReview(contractId: string) {
  const client = useQueryClient()
  const scope = useTenantSessionScope()
  return useMutation({
    mutationFn: ({ mode, payload }: SaveContractReviewVariables) =>
      mode === 'create'
        ? contractsService.rateContract(contractId, payload)
        : contractsService.updateReview(contractId, payload),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: contractsQueryKeys.review(scope.tenantId, scope.userId, scope.role, contractId),
        }),
        client.invalidateQueries({
          queryKey: contractsQueryKeys.reviewPrompts(scope.tenantId, scope.userId, scope.role),
        }),
      ]),
  })
}
