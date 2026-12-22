import { useTenantSessionScope } from '@shared/hooks/use-tenant-session-scope'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  maintenanceProviderQueryKeys,
  maintenanceQueryKeys,
} from '../config/maintenance-query-keys'
import { maintenanceService } from '../services/maintenance-service'
import type { SaveMaintenanceTicketReviewVariables } from '../types/maintenance-review'

export function useMaintenanceTicketReview(ticketId: string) {
  const scope = useTenantSessionScope()
  return useQuery({
    queryKey: [
      ...maintenanceQueryKeys.review(scope.tenantId, ticketId),
      scope.session?.user?.id,
      scope.session?.role,
    ],
    queryFn: () => maintenanceService.getReview(ticketId),
    enabled: scope.enabled && Boolean(ticketId),
  })
}

export function useSaveMaintenanceTicketReview(ticketId: string) {
  const client = useQueryClient()
  const scope = useTenantSessionScope()
  return useMutation({
    mutationFn: ({ mode, payload }: SaveMaintenanceTicketReviewVariables) =>
      mode === 'create'
        ? maintenanceService.rateTicket(ticketId, payload)
        : maintenanceService.updateReview(ticketId, payload),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: maintenanceQueryKeys.review(scope.tenantId, ticketId),
        }),
        client.invalidateQueries({ queryKey: maintenanceProviderQueryKeys.all }),
      ]),
  })
}
