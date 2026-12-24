import type { NotificationKindApi } from '../types/notification'

export const notificationMessageKeys = {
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
} as const satisfies Record<NotificationKindApi, string>
