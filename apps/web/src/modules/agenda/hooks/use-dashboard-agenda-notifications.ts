'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { agendaWallClock } from '@shared/lib/utils/agenda-scheduling'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'

import { isAgendaOutcomeStatus } from '@shared/lib/utils/agenda-outcome'

import { agendaQueryKeys } from '../config/agenda-query-keys'
import { agendaService } from '../services/agenda-service'
import type { AgendaEventNotificationSource } from '../types/dashboard-agenda-notifications'
import type { DashboardNotificationItem } from '@shared/types/dashboard-notification'

export function useDashboardAgendaNotifications(): DashboardNotificationItem[] {
  const { data: session, status } = useSession()
  const tenantId = session?.tenantId
  const t = useTranslations('agenda.dashboard')
  const today = useMemo(() => dayjs().startOf('day'), [])
  const horizonEnd = useMemo(() => today.add(1, 'day'), [today])

  const eventsQuery = useQuery<AgendaEventNotificationSource[]>({
    queryKey: agendaQueryKeys.notifications(
      tenantId,
      session?.user?.id,
      session?.role,
      today.format('YYYY-MM-DD'),
    ),
    queryFn: ({ signal }) =>
      agendaService.listNotificationSources(
        today.toISOString(),
        horizonEnd.toISOString(),
        session?.accessToken ?? '',
        signal,
      ),
    enabled:
      status === 'authenticated' &&
      session?.scope === 'tenant' &&
      !session.authUnavailable &&
      Boolean(tenantId && session.user?.id && session.role && session.accessToken) &&
      session.role !== 'RENTER',
  })

  return useMemo<DashboardNotificationItem[]>(() => {
    if (session?.role === 'RENTER') return []
    const events = eventsQuery.data ?? []

    return events
      .filter(
        (event) =>
          event.status !== 'CANCELLED' &&
          !isAgendaOutcomeStatus(event.status) &&
          event.kind === 'VISIT',
      )
      .map((event) => ({
        href: { pathname: '/dashboard/agenda' as const, query: { eventId: event.id } },
        id: `${event.id}-today-visit`,
        kind: 'todayVisit' as const,
        title: t('todayVisitTitle'),
        message: t('todayVisitMessage', {
          participant: event.participantName,
          property: event.propertyReference ?? event.propertyLabel ?? t('propertyNotInformed'),
          time: agendaWallClock(new Date(event.start)).time,
        }),
      }))
  }, [eventsQuery.data, session?.role, t])
}
