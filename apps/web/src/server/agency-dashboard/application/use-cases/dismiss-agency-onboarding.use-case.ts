import { buildAgencyOnboardingSteps } from '../../domain/agency-onboarding'
import type { AgencyOnboarding, AgencyOnboardingActorInput } from '../../types/agency-onboarding'
import { assertAgencyOnboardingAccess } from '../agency-onboarding-access'
import type { AgencyOnboardingRepository } from '../ports/agency-onboarding-repository.port'

export class DismissAgencyOnboardingUseCase {
  constructor(private readonly repository: AgencyOnboardingRepository) {}

  async execute(input: AgencyOnboardingActorInput): Promise<AgencyOnboarding> {
    await assertAgencyOnboardingAccess(this.repository, input)

    await this.repository.dismiss({
      tenantId: input.actorTenantId,
      dismissedById: input.actorId,
      dismissedAt: new Date(),
    })
    const progress = await this.repository.getProgress(input.actorTenantId)

    return { steps: buildAgencyOnboardingSteps(progress), dismissed: true }
  }
}
