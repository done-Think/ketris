import { describe, expect, it } from 'vitest'

import { overdueAllowedApiPaths } from '@shared/config/overdue-access'
import { allowsApiRequestWhileOverdue, isOverdueOpenPage } from '@shared/lib/auth/overdue-access'

describe('overdue account access', () => {
  it.each(overdueAllowedApiPaths)('allows the payment route %s', (path) => {
    expect(allowsApiRequestWhileOverdue(path)).toBe(true)
  })

  it('allows the sub-routes of an allowed path', () => {
    expect(allowsApiRequestWhileOverdue('/api/session/logout')).toBe(true)
  })

  it.each(['/api/properties', '/api/crm/contacts', '/api/notifications', '/api/auth/users'])(
    'refuses %s',
    (path) => {
      expect(allowsApiRequestWhileOverdue(path)).toBe(false)
    },
  )

  it('does not treat a path that only starts with the same letters as allowed', () => {
    expect(allowsApiRequestWhileOverdue('/api/auth/meetings')).toBe(false)
  })

  it('opens the plan page to the owner only', () => {
    expect(isOverdueOpenPage('/dashboard/plan', 'OWNER')).toBe(true)
    expect(isOverdueOpenPage('/dashboard/plan', 'AGENT')).toBe(false)
  })

  it('opens the profile page to the owner and the broker', () => {
    expect(isOverdueOpenPage('/dashboard/profile', 'OWNER')).toBe(true)
    expect(isOverdueOpenPage('/dashboard/profile', 'AGENT')).toBe(true)
  })

  it('keeps every other page closed', () => {
    expect(isOverdueOpenPage('/dashboard', 'OWNER')).toBe(false)
    expect(isOverdueOpenPage('/dashboard/properties', 'OWNER')).toBe(false)
  })

  it('allows the own user record and nobody else', () => {
    expect(allowsApiRequestWhileOverdue('/api/auth/users/user-1', 'user-1')).toBe(true)
    expect(allowsApiRequestWhileOverdue('/api/auth/users/user-2', 'user-1')).toBe(false)
    expect(allowsApiRequestWhileOverdue('/api/auth/users', 'user-1')).toBe(false)
    expect(allowsApiRequestWhileOverdue('/api/auth/users/user-1/approve', 'user-1')).toBe(false)
  })
})
