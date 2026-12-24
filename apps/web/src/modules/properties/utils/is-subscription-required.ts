const subscriptionErrorCodes: ReadonlySet<string> = new Set([
  'SUBSCRIPTION_REQUIRED',
  'TRIAL_EXPIRED',
])

export function isSubscriptionRequired(code: string | null | undefined): boolean {
  return Boolean(code && subscriptionErrorCodes.has(code))
}
