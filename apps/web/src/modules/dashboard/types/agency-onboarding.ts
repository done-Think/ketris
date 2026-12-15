import type { ComponentType } from 'react'

import type { components } from '@shared/types/generated/api'

export type ApiAgencyOnboarding = components['schemas']['AgencyOnboardingResponse']

export type AgencyOnboardingStepKey = components['schemas']['AgencyOnboardingStep']['key']

export type AgencyOnboardingStepHref =
  | '/dashboard/public-profile/agency'
  | '/dashboard/team'
  | '/dashboard/properties/new'
  | '/dashboard/contracts/new'

export type AgencyOnboardingStepTranslationKey =
  'publishProfile' | 'inviteTeam' | 'addProperty' | 'createContract'

export interface AgencyOnboardingStepConfig {
  translationKey: AgencyOnboardingStepTranslationKey
  href: AgencyOnboardingStepHref
  icon: ComponentType
}

export interface AgencyOnboardingProgress {
  completed: number
  total: number
  percentage: number
}

export interface AgencyOnboardingChecklistProps {
  onboarding: ApiAgencyOnboarding
  dismissing: boolean
  onDismiss: () => void
}
