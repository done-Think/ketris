import type { UserRole } from '@shared/types/user-role'

const instagramRoles = ['OWNER', 'AGENT', 'PROPERTY_OWNER'] as const satisfies readonly UserRole[]

export function canConnectInstagram(role: UserRole | undefined): boolean {
  return Boolean(role && (instagramRoles as readonly UserRole[]).includes(role))
}
