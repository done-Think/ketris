'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { notificationsQueryKeys } from '../config/notifications-query-keys'
import { notificationsService } from '../services/notifications-service'
import type { NotificationPreferenceApi } from '../types/notification'

export function useNotificationPreferences(enabled: boolean) {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const queryClient = useQueryClient()
  const key = notificationsQueryKeys.preferences(userId)

  const query = useQuery({
    queryKey: key,
    queryFn: () => notificationsService.listPreferences(),
    enabled: enabled && Boolean(userId),
  })

  const save = useMutation({
    mutationFn: (preference: NotificationPreferenceApi) =>
      notificationsService.savePreference(preference),
    onMutate: async (preference) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<{ items: NotificationPreferenceApi[] }>(key)
      queryClient.setQueryData(key, {
        items: (previous?.items ?? []).map((item) =>
          item.kind === preference.kind ? preference : item,
        ),
      })
      return { previous }
    },
    onError: (_error, _preference, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
    },
    meta: { errorToast: true },
  })

  return { preferences: query.data?.items ?? [], isLoading: query.isLoading, save }
}
