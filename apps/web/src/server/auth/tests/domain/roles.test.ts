import { describe, expect, it } from 'vitest'

import { isAgencyManager, isAgencyStaff, isPropertyOwner } from '../../domain/roles'
import type { UserRole } from '../../domain/user.entity'

const roles: UserRole[] = ['OWNER', 'AGENT', 'RENTER', 'PROPERTY_OWNER']

describe('user roles', () => {
  it.each(roles)('classifies %s as agency management only when it is OWNER', (role) => {
    expect(isAgencyManager(role)).toBe(role === 'OWNER')
  })

  it.each(roles)('classifies %s as agency team only when it is OWNER or AGENT', (role) => {
    expect(isAgencyStaff(role)).toBe(['OWNER', 'AGENT'].includes(role))
  })

  it('does not mistake the agency owner for the property owner', () => {
    expect(isPropertyOwner('OWNER')).toBe(false)
    expect(isPropertyOwner('PROPERTY_OWNER')).toBe(true)
    expect(isAgencyStaff('PROPERTY_OWNER')).toBe(false)
  })
})
