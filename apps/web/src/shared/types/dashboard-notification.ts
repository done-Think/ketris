export type DashboardNotificationKind =
  'todayVisit' | 'assignedEvent' | 'faceCheckVerification' | 'event'

export type DashboardNotificationHref =
  | {
      pathname:
        | '/dashboard/agenda'
        | '/dashboard/finance'
        | '/dashboard/leads'
        | '/dashboard/maintenance'
        | '/dashboard/proposals'
        | '/dashboard/face_check/my-verifications'
      query?: {
        dueId?: string
        entryId?: string
        eventId?: string
        leadId?: string
        proposalId?: string
        start?: 'next'
      }
    }
  | { pathname: '/dashboard/contracts/[id]'; params: { id: string } }

export type DashboardNotificationItem = {
  href?: DashboardNotificationHref
  id: string
  kind: DashboardNotificationKind
  message: string
  title: string
  metadata?: Record<string, string>
  /** Runs when the person opens the notice, before the navigation. */
  onSelect?: () => void
}

export type DashboardNotificationsButtonProps = {
  placement?: 'pageHeader' | 'navigationHeader'
  notifications?: DashboardNotificationItem[]
  onNotificationSelect?: (notification: DashboardNotificationItem) => void
}
