import { describe, expect, it } from 'vitest'

import { queryDomainKeys, tenantDomainKey } from '@shared/config/query-domains'
import { authQueryKeys } from '@modules/auth/config/auth-query-keys'
import { contractsQueryKeys } from '@modules/contracts/config/query-keys'
import { crmContactQueryKeys } from '@modules/crm/hooks/use-contacts'
import { crmQueryKeys } from '@modules/crm/hooks/use-opportunities'
import { dashboardQueryKeys } from '@modules/dashboard/config/dashboard-query-keys'
import { financialQueryKeys } from '@modules/financial/config/financial-query-keys'
import { maintenanceQueryKeys } from '@modules/maintenance/hooks/use-maintenance'
import { teamQueryKeys } from '@modules/team/config/team-query-keys'
import { agendaQueryKeys } from '@modules/agenda/config/agenda-query-keys'
import { propertyQueryKeys } from '@modules/properties/hooks/use-properties'
import { marketplaceQueryKeys } from '@modules/marketplace/config/marketplace-query-keys'

const tenant = 'tenant-1'

function startsWith(key: readonly unknown[], prefix: readonly unknown[]) {
  return prefix.every((segment, index) => key[index] === segment)
}

/**
 * Cross-module invalidation relies on these prefixes. If an owner changes the shape of its keys,
 * this test fails instead of another module silently invalidating nothing.
 */
describe('query domain keys', () => {
  it.each([
    ['auth', authQueryKeys.users({ tenantId: tenant, userId: 'u', role: 'OWNER' })],
    ['contracts', contractsQueryKeys.list(tenant, 'u', 'OWNER', {})],
    ['crmContacts', crmContactQueryKeys.list(tenant)],
    ['crmOpportunities', crmQueryKeys.list(tenant)],
    ['crmProperties', crmQueryKeys.propertyList(tenant)],
    ['dashboard', dashboardQueryKeys.agencyOverview(tenant)],
    ['financial', financialQueryKeys.chargesList(tenant, [tenant, 'u', 'OWNER'], {})],
    ['maintenance', maintenanceQueryKeys.list(tenant)],
    ['teamMemberships', teamQueryKeys.membershipRequests(tenant, ['u', 'OWNER'])],
  ] as const)('the tenant prefix of %s matches the keys its owner builds', (domain, ownerKey) => {
    expect(startsWith(ownerKey, tenantDomainKey(domain, tenant))).toBe(true)
  })

  it.each([
    ['agenda', agendaQueryKeys.range(tenant, '2026-12-01', '2026-12-31')],
    ['agenda', agendaQueryKeys.organization('charges', tenant)],
    ['properties', propertyQueryKeys.page(tenant, 'u', 'OWNER', {})],
    ['marketplaceProperties', marketplaceQueryKeys.recent(1, 12)],
    ['team', teamQueryKeys.overview([tenant, 'u', 'OWNER'])],
    ['maintenanceOptions', maintenanceQueryKeys.options(tenant, 'u', 'OWNER')],
  ] as const)('every %s key starts with its domain root', (domain, ownerKey) => {
    expect(startsWith(ownerKey, queryDomainKeys[domain])).toBe(true)
  })
})
