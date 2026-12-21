import type { UserRole } from '@shared/types/user-role'

export type TenantAccountType = 'INDIVIDUAL' | 'BROKER' | 'AGENCY'

/** Who the signed-in person is, from role plus the account type of their tenant. */
export type AccessProfile =
  'AGENCY_MANAGER' | 'SOLO_BROKER' | 'INDIVIDUAL_OWNER' | 'AGENT' | 'PROPERTY_OWNER' | 'RENTER'

export type DashboardFeature =
  | 'dashboard'
  | 'pipeline'
  | 'contacts'
  | 'leads'
  | 'team'
  | 'properties'
  | 'contracts'
  | 'faceCheck'
  | 'faceCheckMyVerifications'
  | 'publicProfile'
  | 'agencyPublicProfile'
  | 'agenda'
  | 'maintenance'
  | 'ownerStatement'
  | 'finance'
  | 'charges'
  | 'dataImport'
  | 'plan'

/**
 * Single source of truth for what each profile may open. The sidebar is derived from it and the
 * server layouts enforce it per route. APIs remain the final authority on data.
 */
export const dashboardFeaturesByProfile: Record<AccessProfile, readonly DashboardFeature[]> = {
  AGENCY_MANAGER: [
    'dashboard',
    'pipeline',
    'contacts',
    'leads',
    'team',
    'properties',
    'contracts',
    'faceCheck',
    'faceCheckMyVerifications',
    'agencyPublicProfile',
    'agenda',
    'maintenance',
    'ownerStatement',
    'finance',
    'charges',
    'dataImport',
    'plan',
  ],
  SOLO_BROKER: [
    'dashboard',
    'pipeline',
    'contacts',
    'leads',
    'properties',
    'contracts',
    'faceCheck',
    'faceCheckMyVerifications',
    'publicProfile',
    'agenda',
    'maintenance',
    'ownerStatement',
    'charges',
    'dataImport',
    'plan',
  ],
  INDIVIDUAL_OWNER: [
    'properties',
    'pipeline',
    'contacts',
    'leads',
    'contracts',
    'faceCheck',
    'faceCheckMyVerifications',
    'agenda',
    'maintenance',
    'ownerStatement',
    'charges',
    'dataImport',
    'plan',
  ],
  // The overview of a team broker is filled with their own leads and visits, not the agency's.
  AGENT: [
    'dashboard',
    'pipeline',
    'contacts',
    'leads',
    'properties',
    'contracts',
    'faceCheck',
    'faceCheckMyVerifications',
    'publicProfile',
    'agenda',
    'maintenance',
  ],
  PROPERTY_OWNER: [
    'properties',
    'contracts',
    'charges',
    'ownerStatement',
    'maintenance',
    'agenda',
    'faceCheckMyVerifications',
  ],
  RENTER: [
    'charges',
    'contracts',
    'maintenance',
    'agenda',
    'properties',
    'faceCheckMyVerifications',
  ],
}

export function resolveAccessProfile(
  role: UserRole | undefined,
  accountType: TenantAccountType | undefined,
): AccessProfile | null {
  if (role === 'AGENT' || role === 'PROPERTY_OWNER' || role === 'RENTER') return role
  if (role !== 'OWNER') return null
  if (accountType === 'AGENCY') return 'AGENCY_MANAGER'
  if (accountType === 'BROKER') return 'SOLO_BROKER'
  if (accountType === 'INDIVIDUAL') return 'INDIVIDUAL_OWNER'
  return null
}

export function canAccessFeature(profile: AccessProfile | null, feature: DashboardFeature) {
  return profile !== null && dashboardFeaturesByProfile[profile].includes(feature)
}

export const dashboardFeatureHrefs = {
  dashboard: '/dashboard',
  pipeline: '/crm',
  contacts: '/crm/contacts',
  leads: '/dashboard/leads',
  team: '/dashboard/team',
  properties: '/dashboard/properties',
  contracts: '/dashboard/contracts',
  faceCheck: '/dashboard/face_check',
  faceCheckMyVerifications: '/dashboard/face_check/my-verifications',
  publicProfile: '/dashboard/public-profile',
  agencyPublicProfile: '/dashboard/public-profile/agency',
  agenda: '/dashboard/agenda',
  maintenance: '/dashboard/maintenance',
  ownerStatement: '/dashboard/owner-statement',
  finance: '/dashboard/finance',
  charges: '/dashboard/finance/charges',
  dataImport: '/dashboard/import',
  plan: '/dashboard/plan',
} as const satisfies Record<DashboardFeature, string>

/** First screen a profile may open; where `/dashboard` sends people who have no overview. */
export function homeHrefFor(profile: AccessProfile | null): string | null {
  const first = profile ? dashboardFeaturesByProfile[profile][0] : undefined
  return first ? dashboardFeatureHrefs[first] : null
}

export function navigationHrefsFor(profile: AccessProfile): readonly string[] {
  return dashboardFeaturesByProfile[profile].map((feature) => dashboardFeatureHrefs[feature])
}
