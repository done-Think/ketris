'use client'

import { createContext, useContext, type ReactNode } from 'react'

import type { DashboardNotificationItem } from '@shared/types/dashboard-notification'

/** A hook that returns the notifications to show in the dashboard bell. */
export type DashboardNotificationsSource = () => DashboardNotificationItem[]

const noNotifications: DashboardNotificationItem[] = []

function useNoNotifications(): DashboardNotificationItem[] {
  return noNotifications
}

const SourceContext = createContext<DashboardNotificationsSource>(useNoNotifications)

/**
 * Slot for the shell's notification sources. `shared` cannot import modules, so the app layer,
 * which composes modules, injects the hook. The hook runs only where the bell is rendered.
 * The value must be a stable module-level hook, never one created during render.
 */
export function DashboardNotificationsProvider({
  useNotifications,
  children,
}: {
  useNotifications: DashboardNotificationsSource
  children: ReactNode
}) {
  return <SourceContext.Provider value={useNotifications}>{children}</SourceContext.Provider>
}

export function useDashboardNotificationsSource(): DashboardNotificationItem[] {
  const useNotifications = useContext(SourceContext)
  return useNotifications()
}
