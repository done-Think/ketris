export const RENTER_TENANT_SLUG = 'locatarios'

const SYSTEM_TENANT_SLUGS: readonly string[] = [RENTER_TENANT_SLUG]

/**
 * System tenants hold platform-wide data (every renter account lives in `locatarios`) and are not
 * agencies. Platform actions that would suspend, retype or add an owner to them must be refused.
 */
export function isSystemTenant(slug: string): boolean {
  return SYSTEM_TENANT_SLUGS.includes(slug)
}
