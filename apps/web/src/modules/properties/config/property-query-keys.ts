import { queryDomainKeys } from '@shared/config/query-domains'
import type { PropertyListFilters } from '../types/property'

export const propertyQueryKeys = {
  all: queryDomainKeys.properties,
  mediaUpload: [...queryDomainKeys.properties, 'mediaUpload'] as const,
  list: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
    filters: PropertyListFilters,
  ) => [...propertyQueryKeys.all, 'list', tenantId, userId, role, filters] as const,
  page: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
    filters: PropertyListFilters,
  ) => [...propertyQueryKeys.all, 'page', tenantId, userId, role, filters] as const,
  detail: (id: string) => [...propertyQueryKeys.all, id] as const,
}
