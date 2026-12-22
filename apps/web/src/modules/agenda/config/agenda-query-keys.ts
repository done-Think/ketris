import { queryDomainKeys } from '@shared/config/query-domains'

export const agendaQueryKeys = {
  notificationAll: ['dashboard-agenda-notifications'] as const,
  notifications: (tenantId?: string, userId?: string, role?: string, day?: string) =>
    ['dashboard-agenda-notifications', tenantId, userId, role, day] as const,
  all: queryDomainKeys.agenda,
  events: () => [...queryDomainKeys.agenda, 'events'] as const,
  tenant: (tenantId: string | undefined) =>
    [...queryDomainKeys.agenda, 'events', tenantId] as const,
  reviewInvitation: (tenantId: string, eventId: string) =>
    [...queryDomainKeys.agenda, 'events', tenantId, 'review-invitation', eventId] as const,
  range: (tenantId: string, from: string, to: string, userId?: string, role?: string) =>
    [...queryDomainKeys.agenda, 'events', tenantId, from, to, userId, role] as const,
  properties: (tenantId?: string, userId?: string, role?: string, search = '') =>
    [...queryDomainKeys.agenda, 'properties', tenantId, userId, role, search] as const,
  agents: (tenantId?: string, userId?: string, role?: string) =>
    [...queryDomainKeys.agenda, 'agents', tenantId, userId, role] as const,
  organization: (
    source: 'charges' | 'maintenance',
    tenantId?: string,
    userId?: string,
    role?: string,
  ) => [...queryDomainKeys.agenda, source, tenantId, userId, role] as const,
}
