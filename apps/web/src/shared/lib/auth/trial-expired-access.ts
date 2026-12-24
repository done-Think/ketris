import {
  trialExpiredBlockedApiPaths,
  trialExpiredFeatureModes,
  trialExpiredOpenPaths,
  trialExpiredRestrictedRoles,
  trialExpiredWritableApiPaths,
} from '@shared/config/trial-expired-access'
import { dashboardFeatureHrefs, type DashboardFeature } from '@shared/lib/auth/access-policy'
import type { TrialExpiredMode } from '@shared/types/trial-expired-access'
import type { UserRole } from '@shared/types/user-role'

const readMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

function isWithinPath(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`)
}

export function isTrialRestrictedRole(role: UserRole | undefined): boolean {
  return trialExpiredRestrictedRoles.some((restricted) => restricted === role)
}

export function trialExpiredModeForFeature(feature: DashboardFeature): TrialExpiredMode {
  return trialExpiredFeatureModes[feature]
}

export function trialExpiredFeatureForPath(pathname: string): DashboardFeature | null {
  let match: { feature: DashboardFeature; length: number } | null = null
  for (const [feature, href] of Object.entries(dashboardFeatureHrefs) as [
    DashboardFeature,
    string,
  ][])
    if (isWithinPath(pathname, href) && (!match || href.length > match.length))
      match = { feature, length: href.length }
  return match?.feature ?? null
}

export function trialExpiredModeForPath(pathname: string): TrialExpiredMode {
  if (trialExpiredOpenPaths.some((path) => isWithinPath(pathname, path))) return 'open'
  const feature = trialExpiredFeatureForPath(pathname)
  return feature ? trialExpiredModeForFeature(feature) : 'readOnly'
}

export function allowsApiRequestAfterTrial(method: string, pathname: string): boolean {
  const blocked = Object.values(trialExpiredBlockedApiPaths)
    .flat()
    .some((path) => isWithinPath(pathname, path))
  if (blocked) return false
  if (readMethods.has(method.toUpperCase())) return true
  return trialExpiredWritableApiPaths.some((path) => isWithinPath(pathname, path))
}
