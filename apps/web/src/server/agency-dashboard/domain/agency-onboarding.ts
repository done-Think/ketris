import { isAgencyManager } from '@server/auth/domain/roles'
import type { UserRole } from '@server/auth/domain/user.entity'
import { ForbiddenError } from '@server/shared/errors'

import type {
  AgencyOnboardingProgress,
  AgencyOnboardingStep,
  AgencyOnboardingStepKey,
  TenantAccountType,
} from '../types/agency-onboarding'

export const agencyOnboardingStepKeys = [
  'PUBLISH_PROFILE',
  'INVITE_TEAM',
  'ADD_PROPERTY',
  'CREATE_CONTRACT',
] as const satisfies readonly AgencyOnboardingStepKey[]

export function buildAgencyOnboardingSteps(
  progress: AgencyOnboardingProgress,
): AgencyOnboardingStep[] {
  const completedByStep: Record<AgencyOnboardingStepKey, boolean> = {
    PUBLISH_PROFILE: progress.publishedProfile,
    INVITE_TEAM: progress.teamMember,
    ADD_PROPERTY: progress.property,
    CREATE_CONTRACT: progress.contract,
  }

  return agencyOnboardingStepKeys.map((key) => ({ key, completed: completedByStep[key] }))
}

export function assertCanUseAgencyOnboarding(
  role: UserRole,
  accountType: TenantAccountType | null,
): void {
  if (!isAgencyManager(role) || accountType !== 'AGENCY') {
    throw new ForbiddenError('Só a gestão da imobiliária vê os primeiros passos.')
  }
}
