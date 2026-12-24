import { describe, expect, it } from 'vitest'

import {
  trialExpiredBlockedApiPaths,
  trialExpiredFeatureModes,
} from '@shared/config/trial-expired-access'
import { dashboardFeatureHrefs, type DashboardFeature } from '@shared/lib/auth/access-policy'
import {
  allowsApiRequestAfterTrial,
  isTrialRestrictedRole,
  trialExpiredFeatureForPath,
  trialExpiredModeForPath,
} from '@shared/lib/auth/trial-expired-access'

describe('trial expired screen modes', () => {
  it('gives every dashboard screen a mode', () => {
    expect(Object.keys(trialExpiredFeatureModes).sort()).toEqual(
      Object.keys(dashboardFeatureHrefs).sort(),
    )
  })

  it('lists the API of every blocked screen', () => {
    const blocked = (Object.keys(trialExpiredFeatureModes) as DashboardFeature[]).filter(
      (feature) => trialExpiredFeatureModes[feature] === 'blocked',
    )
    expect(Object.keys(trialExpiredBlockedApiPaths).sort()).toEqual(blocked.sort())
  })

  it.each([
    ['/dashboard/plan', 'open'],
    ['/dashboard/profile', 'open'],
    ['/dashboard/profile/security', 'open'],
    ['/dashboard', 'readOnly'],
    ['/crm/opportunities/opp-1', 'readOnly'],
    ['/dashboard/properties/prop-1/edit', 'readOnly'],
    ['/dashboard/finance/charges', 'readOnly'],
    ['/dashboard/import', 'readOnly'],
    ['/dashboard/owner-statement', 'readOnly'],
    ['/dashboard/face_check/my-verifications/ver-1', 'readOnly'],
    ['/dashboard/face_check', 'blocked'],
    ['/dashboard/face_check/sessions/ses-1', 'blocked'],
  ] as const)('treats %s as %s', (pathname, mode) => {
    expect(trialExpiredModeForPath(pathname)).toBe(mode)
  })

  it('matches the most specific screen of an address', () => {
    expect(trialExpiredFeatureForPath('/dashboard/finance/charges/ch-1')).toBe('charges')
    expect(trialExpiredFeatureForPath('/dashboard/finance')).toBe('finance')
    expect(trialExpiredFeatureForPath('/crm/contacts')).toBe('contacts')
    expect(trialExpiredFeatureForPath('/dashboard/faces')).toBe('dashboard')
  })
})

describe('isTrialRestrictedRole', () => {
  it('restricts the account owner and the brokers', () => {
    expect(isTrialRestrictedRole('OWNER')).toBe(true)
    expect(isTrialRestrictedRole('AGENT')).toBe(true)
  })

  it('never restricts the agency customers', () => {
    expect(isTrialRestrictedRole('RENTER')).toBe(false)
    expect(isTrialRestrictedRole('PROPERTY_OWNER')).toBe(false)
    expect(isTrialRestrictedRole(undefined)).toBe(false)
  })
})

describe('allowsApiRequestAfterTrial', () => {
  it.each([
    ['GET', '/api/properties'],
    ['HEAD', '/api/crm/contacts'],
    ['get', '/api/contracts/c-1'],
    ['GET', '/api/face_check/my-verifications'],
    ['GET', '/api/face_check/access'],
  ])('lets %s %s read data', (method, pathname) => {
    expect(allowsApiRequestAfterTrial(method, pathname)).toBe(true)
  })

  it.each([
    ['POST', '/api/crm/contacts'],
    ['PATCH', '/api/properties/prop-1'],
    ['DELETE', '/api/agenda/events/ev-1'],
    ['POST', '/api/financial/charges/ch-1/payments'],
    ['POST', '/api/auth/users'],
  ])('refuses %s %s', (method, pathname) => {
    expect(allowsApiRequestAfterTrial(method, pathname)).toBe(false)
  })

  it.each([
    ['PATCH', '/api/auth/me'],
    ['POST', '/api/auth/me/password'],
    ['POST', '/api/tenants/current/subscription'],
    ['POST', '/api/notifications/read'],
    ['POST', '/api/session/logout'],
  ])('keeps %s %s available to activate the plan or manage the profile', (method, pathname) => {
    expect(allowsApiRequestAfterTrial(method, pathname)).toBe(true)
  })

  it('refuses reading and writing on a blocked screen', () => {
    expect(allowsApiRequestAfterTrial('GET', '/api/face_check/sessions')).toBe(false)
    expect(allowsApiRequestAfterTrial('POST', '/api/face_check/sessions')).toBe(false)
    expect(allowsApiRequestAfterTrial('GET', '/api/face_check/metrics/overview')).toBe(false)
  })

  it('does not take a sibling path for an allowed one', () => {
    expect(allowsApiRequestAfterTrial('POST', '/api/auth/meeting')).toBe(false)
    expect(allowsApiRequestAfterTrial('POST', '/api/tenants/current-plan')).toBe(false)
  })
})
