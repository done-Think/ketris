import { queryDomainKeys } from '@shared/config/query-domains'
import type { MaintenanceTicketListFilters } from '../types/service'

function normalizeFilters(filters: MaintenanceTicketListFilters) {
  return {
    status: filters.status ?? null,
    priority: filters.priority ?? null,
    category: filters.category ?? null,
    propertyId: filters.propertyId ?? null,
    contractId: filters.contractId ?? null,
    search: filters.search ?? null,
    page: filters.page ?? null,
    pageSize: filters.pageSize ?? null,
    archived: filters.archived ?? false,
    locale: filters.locale ?? 'pt-BR',
  }
}

export const maintenanceQueryKeys = {
  all: queryDomainKeys.maintenance,
  tenant: (tenantId: string | undefined) => [...maintenanceQueryKeys.all, tenantId] as const,
  lists: (tenantId: string | undefined) =>
    [...maintenanceQueryKeys.tenant(tenantId), 'list'] as const,
  list: (tenantId: string | undefined, filters: MaintenanceTicketListFilters = {}) =>
    [...maintenanceQueryKeys.lists(tenantId), normalizeFilters(filters)] as const,
  details: (tenantId: string | undefined) =>
    [...maintenanceQueryKeys.tenant(tenantId), 'detail'] as const,
  detail: (tenantId: string | undefined, ticketId: string) =>
    [...maintenanceQueryKeys.details(tenantId), ticketId] as const,
  activities: (tenantId: string | undefined, ticketId: string) =>
    [...maintenanceQueryKeys.detail(tenantId, ticketId), 'activities'] as const,
  review: (tenantId: string | undefined, ticketId: string) =>
    [...maintenanceQueryKeys.detail(tenantId, ticketId), 'review'] as const,
  contract: (tenantId: string | undefined, contractId: string, locale: string) =>
    [...maintenanceQueryKeys.lists(tenantId), 'contract', contractId, locale] as const,
  options: (tenantId: string | undefined, userId: string | undefined, role: string | undefined) =>
    [...queryDomainKeys.maintenanceOptions, tenantId, userId, role] as const,
}

export const maintenanceProviderQueryKeys = {
  all: ['maintenance-providers'] as const,
  reviews: (tenantId: string | undefined, providerId: string) =>
    [...maintenanceProviderQueryKeys.all, tenantId, 'reviews', providerId] as const,
}
