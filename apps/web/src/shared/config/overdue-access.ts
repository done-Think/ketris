import type { UserRole } from '@shared/types/user-role'

export const overdueAllowedApiPaths = [
  '/api/auth/me',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/session',
  '/api/tenants/current/access',
  '/api/tenants/current/plan',
  '/api/tenants/current/plans',
  '/api/tenants/current/subscription',
] as const

export const overdueOwnUserApiPath = '/api/auth/users'

export const overdueOpenPagePaths = {
  '/dashboard/plan': ['OWNER'],
  '/dashboard/profile': ['OWNER', 'AGENT'],
} as const satisfies Record<string, readonly UserRole[]>
