import type { AgencyOnboardingProgress, ApiAgencyOnboarding } from '../types/agency-onboarding'

export function getAgencyOnboardingProgress(
  onboarding: ApiAgencyOnboarding,
): AgencyOnboardingProgress {
  const total = onboarding.steps.length
  const completed = onboarding.steps.filter((step) => step.completed).length

  return { completed, total, percentage: total ? Math.round((completed / total) * 100) : 0 }
}

export function shouldShowAgencyOnboarding(onboarding: ApiAgencyOnboarding | undefined): boolean {
  if (!onboarding || onboarding.dismissed) return false

  return onboarding.steps.some((step) => !step.completed)
}
