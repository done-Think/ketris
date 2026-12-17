import { describe, expect, it } from 'vitest'

import { groupStatusChangesByTenant, statusAt } from '../../domain/tenant-status-history'
import type { TenantStatusChange } from '../../types/tenant-status-history'

const tenant = { status: 'ACTIVE' as const, createdAt: new Date('2026-01-10T12:00:00.000Z') }

const changes: TenantStatusChange[] = [
  {
    tenantId: 't1',
    fromStatus: 'CANCELED',
    toStatus: 'ACTIVE',
    changedAt: new Date('2026-10-08T12:00:00.000Z'),
  },
  {
    tenantId: 't1',
    fromStatus: 'TRIAL',
    toStatus: 'CANCELED',
    changedAt: new Date('2026-09-20T12:00:00.000Z'),
  },
]

describe('statusAt', () => {
  it('returns null before the creation and at the exact creation instant', () => {
    expect(statusAt(tenant, [], new Date('2026-01-01T00:00:00.000Z'))).toBeNull()
    expect(statusAt(tenant, [], tenant.createdAt)).toBeNull()
  })

  it('without history, the current status applies since the creation', () => {
    expect(statusAt(tenant, [], new Date('2026-03-01T00:00:00.000Z'))).toBe('ACTIVE')
  })

  it('before the first change, its origin status applies', () => {
    expect(statusAt(tenant, changes, new Date('2026-09-01T00:00:00.000Z'))).toBe('TRIAL')
  })

  it('applies the changes before the instant, even out of order', () => {
    expect(statusAt(tenant, changes, new Date('2026-10-01T00:00:00.000Z'))).toBe('CANCELED')
    expect(statusAt(tenant, changes, new Date('2026-11-01T00:00:00.000Z'))).toBe('ACTIVE')
  })

  it('a change at exactly the instant does not apply yet', () => {
    expect(statusAt(tenant, changes, new Date('2026-10-08T12:00:00.000Z'))).toBe('CANCELED')
    expect(statusAt(tenant, changes, new Date('2026-10-08T12:00:00.001Z'))).toBe('ACTIVE')
  })
})

describe('groupStatusChangesByTenant', () => {
  it('agrupa por tenant mantendo a ordem recebida', () => {
    const other: TenantStatusChange = { ...changes[0], tenantId: 't2' }
    const grouped = groupStatusChangesByTenant([changes[0], other, changes[1]])

    expect([...grouped.keys()]).toEqual(['t1', 't2'])
    expect(grouped.get('t1')).toEqual([changes[0], changes[1]])
    expect(grouped.get('t2')).toEqual([other])
  })
})
