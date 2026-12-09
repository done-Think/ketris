import { describe, expect, it } from 'vitest'

import { toNotificationHref } from '../utils/to-notification-href'

describe('toNotificationHref', () => {
  it('maps the stored paths to typed links', () => {
    expect(toNotificationHref('/dashboard/contracts/c1')).toEqual({
      pathname: '/dashboard/contracts/[id]',
      params: { id: 'c1' },
    })
    expect(toNotificationHref('/dashboard/proposals?proposalId=p1')).toEqual({
      pathname: '/dashboard/proposals',
      query: { proposalId: 'p1' },
    })
    expect(toNotificationHref('/dashboard/maintenance')).toEqual({
      pathname: '/dashboard/maintenance',
    })
  })

  it('ignores missing or unknown paths', () => {
    expect(toNotificationHref(null)).toBeUndefined()
    expect(toNotificationHref('/somewhere/else')).toBeUndefined()
  })
})
