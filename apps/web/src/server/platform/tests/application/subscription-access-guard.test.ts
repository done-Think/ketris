import { describe, expect, it, vi } from 'vitest'

import type { PlatformTenantRepository } from '../../application/ports/platform-tenant-repository.port'
import { SubscriptionAccessGuard } from '../../application/subscription-access-guard'
import { SubscriptionRequiredError } from '../../domain/errors'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { TenantStatus } from '../../types/tenant-account'

function tenant(status: TenantStatus): PlatformTenant {
  return {
    id: 't1',
    name: 'Conta A',
    slug: 'conta-a',
    accountType: 'INDIVIDUAL',
    status,
    canceledAt: null,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  }
}

function createGuard(found: PlatformTenant | null) {
  const tenants: PlatformTenantRepository = {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(found),
    updateAccount: vi.fn(),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn(),
  }
  return new SubscriptionAccessGuard(tenants)
}

describe('SubscriptionAccessGuard', () => {
  it('lets an account with an active subscription publish', async () => {
    await expect(createGuard(tenant('ACTIVE')).assertCanPublish('t1')).resolves.toBeUndefined()
  })

  it.each(['TRIAL', 'SUSPENDED', 'CANCELED'] as const)(
    'asks a %s account to subscribe before publishing',
    async (status) => {
      await expect(createGuard(tenant(status)).assertCanPublish('t1')).rejects.toThrow(
        SubscriptionRequiredError,
      )
    },
  )

  it('asks for a subscription when the account is not found', async () => {
    await expect(createGuard(null).assertCanPublish('t1')).rejects.toThrow(
      SubscriptionRequiredError,
    )
  })
})
