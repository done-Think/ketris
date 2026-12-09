import type { NotificationKindApi } from '../types/notification'

export const notificationMessageKeys = {
  PROPOSAL_RECEIVED: 'proposalReceived',
  PROPOSAL_ANSWERED: 'proposalAnswered',
  CONTRACT_READY_TO_SIGN: 'contractReadyToSign',
  CONTRACT_ACTIVATED: 'contractActivated',
  MAINTENANCE_OPENED: 'maintenanceOpened',
  MAINTENANCE_UPDATED: 'maintenanceUpdated',
  MAINTENANCE_COMPLETED: 'maintenanceCompleted',
} as const satisfies Record<NotificationKindApi, string>
