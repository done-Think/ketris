/**
 * Root segment of each module's React Query keys.
 *
 * Frontend modules must not import each other, so cross-module cache invalidation cannot reuse the
 * owner's key factory. Every owner factory starts its keys from the root here, and other modules
 * invalidate through the same root. Renaming a root here renames it for the owner and for every
 * module that invalidates it. Map of who invalidates what: docs/frontend-query-keys.md.
 */
const crm = ['crm'] as const
const marketplace = ['marketplace'] as const

export const queryDomainKeys = {
  agenda: ['agenda'] as const,
  auth: ['auth'] as const,
  contracts: ['contracts'] as const,
  crm,
  crmContacts: [...crm, 'contacts'] as const,
  crmOpportunities: [...crm, 'opportunities'] as const,
  crmProperties: [...crm, 'properties'] as const,
  crmPublishedProperty: [...crm, 'published-property'] as const,
  dashboard: ['dashboard'] as const,
  financial: ['financial'] as const,
  instagramConnection: ['instagram-connection'] as const,
  instagramPublications: ['instagram-publications'] as const,
  maintenance: ['maintenance'] as const,
  maintenanceOptions: ['maintenance-options'] as const,
  marketplace,
  marketplaceProperties: [...marketplace, 'properties'] as const,
  properties: ['properties'] as const,
  team: ['team'] as const,
  teamMemberships: ['team-memberships'] as const,
} as const

export type QueryDomain = keyof typeof queryDomainKeys

/**
 * Prefix for one tenant's data of a domain. Only for domains whose owner factory places the tenant
 * right after the root (verified in shared/tests/config/query-domains.test.ts).
 */
export function tenantDomainKey(
  domain:
    | 'auth'
    | 'contracts'
    | 'crmContacts'
    | 'crmOpportunities'
    | 'crmProperties'
    | 'dashboard'
    | 'financial'
    | 'maintenance'
    | 'teamMemberships',
  tenantId: string | undefined,
) {
  return [...queryDomainKeys[domain], tenantId] as const
}
