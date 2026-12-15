import { isAgencyManager } from '@server/auth/domain/roles'

import { assertCanUseAgencyOnboarding } from '../domain/agency-onboarding'
import type { AgencyOnboardingActorInput } from '../types/agency-onboarding'
import type { AgencyOnboardingRepository } from './ports/agency-onboarding-repository.port'

export async function assertAgencyOnboardingAccess(
  repository: AgencyOnboardingRepository,
  input: AgencyOnboardingActorInput,
): Promise<void> {
  const accountType = isAgencyManager(input.actorRole)
    ? await repository.findTenantAccountType(input.actorTenantId)
    : null
  assertCanUseAgencyOnboarding(input.actorRole, accountType)
}
