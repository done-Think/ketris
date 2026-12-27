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
    expect(toNotificationHref('/dashboard/public-profile')).toEqual({
      pathname: '/dashboard/public-profile',
    })
    expect(toNotificationHref('/dashboard/public-profile/agency')).toEqual({
      pathname: '/dashboard/public-profile/agency',
    })
  })

  it('keeps only a known filter of the received reviews panel', () => {
    expect(toNotificationHref('/dashboard/public-profile/agency?reviews=disputed')).toEqual({
      pathname: '/dashboard/public-profile/agency',
      query: { reviews: 'disputed' },
    })
    expect(toNotificationHref('/dashboard/public-profile?reviews=unanswered&x=1')).toEqual({
      pathname: '/dashboard/public-profile',
      query: { reviews: 'unanswered' },
    })
    expect(toNotificationHref('/dashboard/public-profile?reviews=all')).toEqual({
      pathname: '/dashboard/public-profile',
    })
    expect(
      toNotificationHref('/dashboard/public-profile/agency?reviews=javascript:alert(1)&next=/x'),
    ).toEqual({ pathname: '/dashboard/public-profile/agency' })
  })

  it('ignores missing or unknown paths', () => {
    expect(toNotificationHref(null)).toBeUndefined()
    expect(toNotificationHref('/somewhere/else')).toBeUndefined()
  })
})
