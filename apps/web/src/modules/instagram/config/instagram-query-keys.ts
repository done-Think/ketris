import { queryDomainKeys } from '@shared/config/query-domains'

export const instagramQueryKeys = {
  connection: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
  ) => [...queryDomainKeys.instagramConnection, tenantId, userId, role] as const,
  publications: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
    propertyId: string,
  ) => [...queryDomainKeys.instagramPublications, tenantId, userId, role, propertyId] as const,
}
