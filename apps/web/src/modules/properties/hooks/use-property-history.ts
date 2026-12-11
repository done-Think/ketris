import { useQuery } from '@tanstack/react-query'
import { useQueryScope } from '@shared/hooks/use-query-scope'
import { propertyQueryKeys } from '../config/property-query-keys'
import { propertyHistoryService } from '../services/property-history-service'

export function usePropertyHistory(id: string, page: number) {
  const { scope, tenantId, userId, role } = useQueryScope()
  return useQuery({
    queryKey: propertyQueryKeys.history(id, tenantId, userId, role, page),
    queryFn: ({ signal }) => propertyHistoryService.list(id, page, signal),
    enabled: Boolean(id && tenantId && role !== 'RENTER'),
    meta: { scope },
    retry: false,
  })
}
export function usePropertyHistoryEvent(id: string, eventId: string | null) {
  const { scope, tenantId, userId, role } = useQueryScope()
  return useQuery({
    queryKey: propertyQueryKeys.historyEvent(id, tenantId, userId, role, eventId),
    queryFn: ({ signal }) => propertyHistoryService.get(id, eventId!, signal),
    placeholderData: undefined,
    enabled: Boolean(eventId && tenantId && role !== 'RENTER'),
    meta: { scope },
    retry: false,
  })
}
