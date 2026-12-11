export const TRIAL_DAYS = 14

const DAY_IN_MS = 24 * 60 * 60 * 1000

export function trialEndsAtFrom(start: Date): Date {
  return new Date(start.getTime() + TRIAL_DAYS * DAY_IN_MS)
}
