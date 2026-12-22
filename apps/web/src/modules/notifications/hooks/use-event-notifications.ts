'use client'

import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'

import type { DashboardNotificationItem } from '@shared/types/dashboard-notification'

import { notificationsQueryKeys } from '../config/notifications-query-keys'
import { notificationsService } from '../services/notifications-service'
import { toNotificationHref } from '../utils/to-notification-href'
import { notificationMessageKeys } from '../utils/notification-message-keys'

const REFRESH_INTERVAL_MS = 60_000

/** Unread notices of the lease events, shown in the dashboard bell. Reading one clears it. */
export function useEventNotifications(): DashboardNotificationItem[] {
  const { data: session, status } = useSession()
  const userId = session?.user?.id
  const t = useTranslations('dashboard.notificationsCenter.events')
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: notificationsQueryKeys.list(userId),
    queryFn: ({ signal }) => notificationsService.list(session?.accessToken ?? '', signal),
    refetchInterval: REFRESH_INTERVAL_MS,
    enabled:
      status === 'authenticated' &&
      session?.scope === 'tenant' &&
      !session.authUnavailable &&
      Boolean(userId && session.accessToken),
  })

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsService.markRead([id]),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsQueryKeys.all }),
  })

  return useMemo<DashboardNotificationItem[]>(
    () =>
      (query.data?.items ?? [])
        .filter((item) => !item.read)
        .map((item) => {
          const key = notificationMessageKeys[item.kind]
          return {
            id: `event-${item.id}`,
            kind: 'event' as const,
            title: t(`${key}.title`, item.params),
            message: t(`${key}.message`, item.params),
            href: toNotificationHref(item.href),
            onSelect: () => markRead.mutate(item.id),
          }
        }),
    [query.data, t, markRead],
  )
}
