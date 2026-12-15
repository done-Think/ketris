import { buildAgencyOnboardingSteps } from '../../domain/agency-onboarding'
import type { AgencyOnboarding, AgencyOnboardingActorInput } from '../../types/agency-onboarding'
import { assertAgencyOnboardingAccess } from '../agency-onboarding-access'
import type { AgencyOnboardingRepository } from '../ports/agency-onboarding-repository.port'

export class GetAgencyOnboardingUseCase {
  constructor(private readonly repository: AgencyOnboardingRepository) {}

  async execute(input: AgencyOnboardingActorInput): Promise<AgencyOnboarding> {
    await assertAgencyOnboardingAccess(this.repository, input)

    const [progress, dismissed] = await Promise.all([
      this.repository.getProgress(input.actorTenantId),
      this.repository.isDismissed(input.actorTenantId),
    ])

    return { steps: buildAgencyOnboardingSteps(progress), dismissed }
  }
}
