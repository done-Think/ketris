const BILLING_EXEMPT_LOCKED_STATUSES: readonly string[] = ['SUSPENDED', 'BLOCKED']

export function isLockedForBillingExempt(status: string): boolean {
  return BILLING_EXEMPT_LOCKED_STATUSES.includes(status)
}
