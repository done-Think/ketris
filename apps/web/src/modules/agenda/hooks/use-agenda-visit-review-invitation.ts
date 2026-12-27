import { useQuery } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { agendaQueryKeys } from '../config/agenda-query-keys'
import { agendaService } from '../services/agenda-service'

export function useAgendaVisitReviewInvitation(eventId: string, enabled: boolean) {
  const { data: session } = useSession()
  const tenantId = session?.tenantId ?? ''

  return useQuery({
    queryKey: agendaQueryKeys.reviewInvitation(tenantId, eventId),
    queryFn: () => agendaService.getReviewInvitation(eventId),
    enabled: enabled && Boolean(tenantId),
  })
}
