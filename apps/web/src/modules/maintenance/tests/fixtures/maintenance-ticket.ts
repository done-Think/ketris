import type {
  ApiMaintenanceTicket,
  ApiMaintenanceTicketListItem,
  MaintenancePermissions,
} from '../../types/service'

export function maintenancePermissionsFixture(
  overrides: Partial<MaintenancePermissions> = {},
): MaintenancePermissions {
  return {
    linkContract: false,
    schedule: false,
    edit: false,
    comment: false,
    collaborate: false,
    assume: false,
    assign: false,
    provider: false,
    requestReplacement: false,
    start: false,
    complete: false,
    finish: false,
    confirm: false,
    contest: false,
    cancel: false,
    reopen: false,
    delete: false,
    restore: false,
    ...overrides,
  }
}

export function maintenanceTicketListItemFixture(
  overrides: Partial<ApiMaintenanceTicketListItem> = {},
): ApiMaintenanceTicketListItem {
  return {
    id: 'ticket',
    propertyId: 'property',
    propertyTitle: 'Property',
    contractId: null,
    scheduledAt: null,
    responsibleId: null,
    responsibleName: null,
    deletedAt: null,
    permissions: maintenancePermissionsFixture(),
    category: 'PLUMBING',
    priority: 'NORMAL',
    status: 'OPEN',
    title: 'Ticket',
    openedByName: 'User',
    resolvedAt: null,
    createdAt: '2026-10-29T12:00:00.000Z',
    updatedAt: '2026-10-29T12:00:00.000Z',
    ...overrides,
  }
}

export function maintenanceTicketFixture(
  overrides: Partial<ApiMaintenanceTicket> = {},
): ApiMaintenanceTicket {
  return {
    ...maintenanceTicketListItemFixture(),
    provider: null,
    completedByRole: null,
    replacementRequests: [],
    description: 'Ticket description',
    openedById: 'user',
    activities: [],
    attachments: [],
    ...overrides,
  }
}
