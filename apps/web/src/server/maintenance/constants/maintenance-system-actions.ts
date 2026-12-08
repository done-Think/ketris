import type { MaintenanceAction } from '../types/maintenance-ticket'

export const maintenanceActionActivityCodes: Record<MaintenanceAction['action'], string> = {
  linkContract: 'CONTRACT_LINKED',
  schedule: 'SERVICE_SCHEDULED',
  start: 'STATUS_CHANGED',
  complete: 'STATUS_CHANGED',
  finish: 'RENTER_FINISHED',
  confirm: 'STATUS_CHANGED',
  contest: 'RESOLUTION_CONTESTED',
  cancel: 'STATUS_CHANGED',
  reopen: 'TICKET_REOPENED',
  assume: 'RESPONSIBLE_UPDATED',
  assign: 'RESPONSIBLE_UPDATED',
  restore: 'TICKET_RESTORED',
  provider: 'PROVIDER_UPDATED',
  requestReplacement: 'PROVIDER_REPLACEMENT_REQUESTED',
  approveReplacement: 'PROVIDER_REPLACEMENT_APPROVED',
  rejectReplacement: 'PROVIDER_REPLACEMENT_REJECTED',
}
