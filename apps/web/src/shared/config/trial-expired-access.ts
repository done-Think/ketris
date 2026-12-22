import type { DashboardFeature } from '@shared/lib/auth/access-policy'
import type { TrialExpiredMode } from '@shared/types/trial-expired-access'

export const trialExpiredRestrictedRoles = ['OWNER', 'AGENT'] as const

export const trialExpiredFeatureModes = {
  dashboard: 'readOnly',
  pipeline: 'readOnly',
  contacts: 'readOnly',
  leads: 'readOnly',
  team: 'readOnly',
  properties: 'readOnly',
  contracts: 'readOnly',
  faceCheck: 'blocked',
  faceCheckMyVerifications: 'readOnly',
  publicProfile: 'readOnly',
  agencyPublicProfile: 'readOnly',
  agenda: 'readOnly',
  maintenance: 'readOnly',
  ownerStatement: 'readOnly',
  finance: 'readOnly',
  charges: 'readOnly',
  dataImport: 'readOnly',
  plan: 'open',
} as const satisfies Record<DashboardFeature, TrialExpiredMode>

export const trialExpiredOpenPaths = ['/dashboard/profile'] as const

export const trialExpiredBlockedApiPaths = {
  faceCheck: [
    '/api/face_check/sessions',
    '/api/face_check/settings',
    '/api/face_check/properties',
    '/api/face_check/metrics',
  ],
} as const satisfies Partial<Record<DashboardFeature, readonly string[]>>

export const trialExpiredWritableApiPaths = [
  '/api/auth/me',
  '/api/tenants/current',
  '/api/notifications',
  '/api/session/logout',
] as const
