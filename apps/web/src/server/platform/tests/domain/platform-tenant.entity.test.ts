import { describe, expect, it } from 'vitest'

import { toPlatformTenantResponse } from '../../domain/platform-tenant.entity'
import type { PlatformTenant } from '../../types/platform-tenant'

const tenant: PlatformTenant = {
  id: 't1',
  name: 'Imobiliária A',
  slug: 'imobiliaria-a',
  accountType: 'AGENCY',
  status: 'ACTIVE',
  canceledAt: null,
  accessUntil: new Date('2027-04-10T00:00:00.000Z'),
  billingExempt: false,
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
}

describe('toPlatformTenantResponse', () => {
  it('serializes accessUntil as a calendar day', () => {
    expect(toPlatformTenantResponse(tenant).accessUntil).toBe('2027-04-10')
  })

  it('keeps accessUntil null when the tenant has no paid access date', () => {
    expect(toPlatformTenantResponse({ ...tenant, accessUntil: null }).accessUntil).toBeNull()
  })
})
