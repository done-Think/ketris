import { describe, expect, it } from 'vitest'

import { TenantAccessBlockedError, TenantBlockedError } from '../../domain/errors'
import { assertUserCanAuthenticate } from '../../domain/user-access-policy'
import type { User } from '../../domain/user.entity'

const user: User = {
  id: 'user-1',
  tenantId: 'tenant-1',
  name: 'Ana',
  email: 'ana@example.test',
  passwordHash: 'hash',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
  tenantStatus: 'ACTIVE',
  emailVerifiedAt: new Date(),
}

describe('assertUserCanAuthenticate', () => {
  it('lets an overdue (SUSPENDED) account authenticate', () => {
    expect(() => assertUserCanAuthenticate({ ...user, tenantStatus: 'SUSPENDED' })).not.toThrow()
  })

  it('refuses a BLOCKED account with TenantBlockedError carrying the user id', () => {
    let caught: unknown
    try {
      assertUserCanAuthenticate({ ...user, tenantStatus: 'BLOCKED' })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(TenantBlockedError)
    expect(caught).toMatchObject({ status: 403, code: 'TENANT_BLOCKED', userId: 'user-1' })
  })

  it('keeps refusing a CANCELED account with TENANT_ACCESS_BLOCKED', () => {
    expect(() => assertUserCanAuthenticate({ ...user, tenantStatus: 'CANCELED' })).toThrow(
      TenantAccessBlockedError,
    )
  })
})
