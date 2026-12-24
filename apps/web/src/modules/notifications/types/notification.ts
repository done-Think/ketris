export const notificationKinds = [
  'PROPOSAL_RECEIVED',
  'PROPOSAL_ANSWERED',
  'CONTRACT_READY_TO_SIGN',
  'CONTRACT_ACTIVATED',
  'CONTRACT_EXPIRING',
  'MAINTENANCE_OPENED',
  'MAINTENANCE_UPDATED',
  'MAINTENANCE_COMPLETED',
  'MAINTENANCE_PROVIDER_LOW_RATINGS',
  'REVIEW_INVITATION',
  'CONTRACT_REVIEW_OPEN',
] as const

export type NotificationKindApi = (typeof notificationKinds)[number]

export interface NotificationApi {
  id: string
  kind: NotificationKindApi
  params: Record<string, string>
  href: string | null
  read: boolean
  createdAt: string
}

export interface NotificationsResponse {
  items: NotificationApi[]
  unreadCount: number
}

export interface NotificationPreferenceApi {
  kind: NotificationKindApi
  inApp: boolean
  email: boolean
}

export interface NotificationPreferencesResponse {
  items: NotificationPreferenceApi[]
}
