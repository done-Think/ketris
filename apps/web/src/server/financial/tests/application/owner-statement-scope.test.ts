import { describe, expect, it } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import { resolveOwnerStatementScope } from '../../application/owner-statement-scope'

const actor = { actorId: 'user-1', actorTenantId: 'tenant-1' }

describe('resolveOwnerStatementScope', () => {
  it('gives the property owner the own properties of the account and the linked contracts', () => {
    expect(resolveOwnerStatementScope({ ...actor, actorRole: 'PROPERTY_OWNER' })).toEqual({
      userId: 'user-1',
      ownedPropertiesTenantId: 'tenant-1',
    })
  })

  it('gives the account owner only the contracts where they are linked as landlord', () => {
    expect(resolveOwnerStatementScope({ ...actor, actorRole: 'OWNER' })).toEqual({
      userId: 'user-1',
      ownedPropertiesTenantId: null,
    })
  })

  it.each(['AGENT', 'RENTER'] as const)('refuses the %s role', (actorRole) => {
    expect(() => resolveOwnerStatementScope({ ...actor, actorRole })).toThrow(ForbiddenError)
  })
})
