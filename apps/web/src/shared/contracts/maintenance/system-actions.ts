const systemActionKeys = {
  TICKET_CREATED: 'created',
  TICKET_UPDATED: 'updated',
  TICKET_ARCHIVED: 'archived',
  CONTRACT_LINKED: 'contractLinked',
  SERVICE_SCHEDULED: 'scheduled',
  RENTER_FINISHED: 'renterFinished',
  STATUS_CHANGED: 'statusChanged',
  RESOLUTION_CONTESTED: 'contested',
  TICKET_REOPENED: 'reopened',
  RESPONSIBLE_UPDATED: 'responsibleUpdated',
  TICKET_RESTORED: 'restored',
  PROVIDER_UPDATED: 'providerUpdated',
  PROVIDER_REPLACEMENT_REQUESTED: 'replacementRequested',
  PROVIDER_REPLACEMENT_APPROVED: 'replacementApproved',
  PROVIDER_REPLACEMENT_REJECTED: 'replacementRejected',
  LINKS_REGULARIZED: 'linksRegularized',
  ATTACHMENT_ADDED: 'attachmentAdded',
} as const

export const maintenanceSystemActionKeys: Record<
  string,
  (typeof systemActionKeys)[keyof typeof systemActionKeys]
> = systemActionKeys
