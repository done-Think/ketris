import { queryDomainKeys } from '@shared/config/query-domains'
import type { ContactFilters } from '../types/contact'
import type { InteractionTarget } from '../types/interaction'
import type { OpportunityFilters } from '../types/opportunity'
import type { CrmPropertySearchFilters } from '../types/property'

function normalizeOpportunityFilters(filters: OpportunityFilters) {
  return {
    ...filters,
    status: filters.status ?? null,
    includeArchived: filters.includeArchived ?? false,
  }
}

export const crmQueryKeys = {
  all: queryDomainKeys.crm,
  opportunities: () => [...crmQueryKeys.all, 'opportunities'] as const,
  tenant: (tenantId: string | undefined) => [...crmQueryKeys.opportunities(), tenantId] as const,
  lists: (tenantId: string | undefined) => [...crmQueryKeys.tenant(tenantId), 'list'] as const,
  list: (
    tenantId: string | undefined,
    filters: OpportunityFilters = {},
    actorKey: readonly string[] = [],
  ) => [...crmQueryKeys.lists(tenantId), actorKey, normalizeOpportunityFilters(filters)] as const,
  details: (tenantId: string | undefined) => [...crmQueryKeys.tenant(tenantId), 'detail'] as const,
  detail: (tenantId: string | undefined, opportunityId: string, actorKey: readonly string[] = []) =>
    [...crmQueryKeys.details(tenantId), opportunityId, actorKey] as const,
  properties: () => [...crmQueryKeys.all, 'properties'] as const,
  propertyTenant: (tenantId: string | undefined) =>
    [...crmQueryKeys.properties(), tenantId] as const,
  propertyLists: (tenantId: string | undefined) =>
    [...crmQueryKeys.propertyTenant(tenantId), 'list'] as const,
  propertyList: (
    tenantId: string | undefined,
    filters: CrmPropertySearchFilters = {},
    actorKey: readonly string[] = [],
  ) => [...crmQueryKeys.propertyLists(tenantId), actorKey, filters] as const,
  propertyDetails: (tenantId: string | undefined) =>
    [...crmQueryKeys.propertyTenant(tenantId), 'detail'] as const,
  propertyDetail: (
    tenantId: string | undefined,
    propertyId: string,
    actorKey: readonly string[] = [],
  ) => [...crmQueryKeys.propertyDetails(tenantId), propertyId, actorKey] as const,
  leads: () => [...crmQueryKeys.all, 'leads'] as const,
  leadsTenant: (tenantId: string | undefined) => [...crmQueryKeys.leads(), tenantId] as const,
  leadsList: (tenantId: string | undefined, filters = {}, actorKey: readonly string[] = []) =>
    [...crmQueryKeys.leadsTenant(tenantId), 'list', actorKey, filters] as const,
  interactions: () => [...crmQueryKeys.all, 'interactions'] as const,
  interactionsTenant: (tenantId: string | undefined) =>
    [...crmQueryKeys.interactions(), tenantId] as const,
  interactionsList: (
    tenantId: string | undefined,
    target: InteractionTarget,
    page: number,
    actorKey: readonly string[] = [],
  ) =>
    [
      ...crmQueryKeys.interactionsTenant(tenantId),
      'list',
      actorKey,
      target.kind,
      target.id,
      page,
    ] as const,
}

function normalizeContactFilters(filters: ContactFilters) {
  return {
    ...filters,
    type: filters.type ?? null,
    q: filters.q ?? null,
    includeArchived: filters.includeArchived ?? false,
  }
}

export const crmContactQueryKeys = {
  all: queryDomainKeys.crmContacts,
  tenant: (tenantId: string | undefined) => [...crmContactQueryKeys.all, tenantId] as const,
  lists: (tenantId: string | undefined) =>
    [...crmContactQueryKeys.tenant(tenantId), 'list'] as const,
  list: (
    tenantId: string | undefined,
    filters: ContactFilters = {},
    actorKey: readonly string[] = [],
  ) =>
    [...crmContactQueryKeys.lists(tenantId), actorKey, normalizeContactFilters(filters)] as const,
  details: (tenantId: string | undefined) =>
    [...crmContactQueryKeys.tenant(tenantId), 'detail'] as const,
  detail: (tenantId: string | undefined, contactId: string, actorKey: readonly string[] = []) =>
    [...crmContactQueryKeys.details(tenantId), contactId, actorKey] as const,
}
