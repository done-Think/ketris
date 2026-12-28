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
  'REVIEW_RECEIVED',
  'REVIEW_DISPUTE_DECIDED',
  'REVIEW_MODERATED',
] as const

export type NotificationKind = (typeof notificationKinds)[number]

// Message key of each kind under `dashboard.notificationsCenter.events`.
export const notificationMessageKeys: Record<NotificationKind, string> = {
  PROPOSAL_RECEIVED: 'proposalReceived',
  PROPOSAL_ANSWERED: 'proposalAnswered',
  CONTRACT_READY_TO_SIGN: 'contractReadyToSign',
  CONTRACT_ACTIVATED: 'contractActivated',
  CONTRACT_EXPIRING: 'contractExpiring',
  MAINTENANCE_OPENED: 'maintenanceOpened',
  MAINTENANCE_UPDATED: 'maintenanceUpdated',
  MAINTENANCE_COMPLETED: 'maintenanceCompleted',
  MAINTENANCE_PROVIDER_LOW_RATINGS: 'maintenanceProviderLowRatings',
  REVIEW_INVITATION: 'reviewInvitation',
  CONTRACT_REVIEW_OPEN: 'contractReviewOpen',
  REVIEW_RECEIVED: 'reviewReceived',
  REVIEW_DISPUTE_DECIDED: 'reviewDisputeDecided',
  REVIEW_MODERATED: 'reviewModerated',
}

export type NotificationParams = Record<string, string>

export interface NotificationPreference {
  kind: NotificationKind
  inApp: boolean
  email: boolean
}

export interface UserNotificationRecord {
  id: string
  kind: NotificationKind
  params: NotificationParams
  href: string | null
  readAt: Date | null
  createdAt: Date
}

export interface NotificationRecipient {
  id: string
  name: string
  email: string
  locale: string | null
}
