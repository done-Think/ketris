import {
  overdueAllowedApiPaths,
  overdueOpenPagePaths,
  overdueOwnUserApiPath,
} from '@shared/config/overdue-access'
import type { UserRole } from '@shared/types/user-role'

function isWithinPath(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`)
}

export function allowsApiRequestWhileOverdue(pathname: string, userId?: string): boolean {
  if (userId && pathname === `${overdueOwnUserApiPath}/${userId}`) return true
  return overdueAllowedApiPaths.some((path) => isWithinPath(pathname, path))
}

export function isOverdueOpenPage(pathname: string, role: UserRole | undefined): boolean {
  return Object.entries(overdueOpenPagePaths).some(
    ([path, roles]) =>
      isWithinPath(pathname, path) &&
      (roles as readonly string[]).some((allowed) => allowed === role),
  )
}
