'use client'

import { useMemo } from 'react'

import { useDashboardAgendaNotifications } from '@modules/agenda/dashboard-notifications'
import { useDashboardFaceCheckNotifications } from '@modules/face_check/dashboard-notifications'
import type { DashboardNotificationItem } from '@shared/types/dashboard-notification'

/** Notification sources of the dashboard bell, composed here because modules cannot import each other. */
export function useAppDashboardNotifications(): DashboardNotificationItem[] {
  const faceCheck = useDashboardFaceCheckNotifications()
  const agenda = useDashboardAgendaNotifications()
  return useMemo(() => [...faceCheck, ...agenda], [faceCheck, agenda])
}
