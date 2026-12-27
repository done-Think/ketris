import { AgencyProfileNotFoundError } from '../../domain/errors'
import type { AgencyProfile } from '../../types/agency-profile'
import { ratingOfSummary } from '../../domain/public-rating'
import type { ReviewedProfile } from '../../types/public-ratings'
import type { AgencyProfileRepository } from '../ports/agency-profile-repository.port'
import type { PublicRatings } from '../ports/public-ratings.port'
import type { GetAgencyProfileInput } from '../../types/use-case-inputs'

export class GetAgencyProfileUseCase {
  constructor(
    private readonly agencyProfileRepository: AgencyProfileRepository,
    private readonly ratings: PublicRatings,
  ) {}

  async execute(input: GetAgencyProfileInput): Promise<ReviewedProfile<AgencyProfile>> {
    const profile =
      input.slug && input.creci
        ? await this.agencyProfileRepository.findPublishedBySlug(input.slug, input.creci)
        : input.id
          ? await this.agencyProfileRepository.findPublishedById(input.id)
          : null

    if (!profile) {
      throw new AgencyProfileNotFoundError()
    }

    const reviewSummary = await this.ratings.summaryOf('AGENCY', {
      id: profile.id,
      tenantId: profile.id,
    })

    return { ...profile, rating: ratingOfSummary(reviewSummary), reviewSummary }
  }
}
