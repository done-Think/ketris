import type { UserRole } from '@server/auth/domain/user.entity'
import type { TenantAccountType } from '@server/auth/types/user-access'

export type AgencyOnboardingStepKey =
  'PUBLISH_PROFILE' | 'INVITE_TEAM' | 'ADD_PROPERTY' | 'CREATE_CONTRACT'

export interface AgencyOnboardingProgress {
  publishedProfile: boolean
  teamMember: boolean
  property: boolean
  contract: boolean
}

export interface AgencyOnboardingStep {
  key: AgencyOnboardingStepKey
  completed: boolean
}

export interface AgencyOnboarding {
  steps: AgencyOnboardingStep[]
  dismissed: boolean
}

export interface AgencyOnboardingDismissalInput {
  tenantId: string
  dismissedById: string
  dismissedAt: Date
}

export interface AgencyOnboardingActorInput {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
}

export type { TenantAccountType }
