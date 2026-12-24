import { BrokerProfileNotFoundError } from '../../domain/errors'
import { toPublicBrokerProfile } from '../../domain/broker-profile.entity'
import { ratingOfSummary } from '../../domain/public-rating'
import type { PublicBrokerProfile } from '../../types/broker-profile'
import type { ReviewedProfile } from '../../types/public-ratings'
import type { BrokerProfileRepository } from '../ports/broker-profile-repository.port'
import type { PublicRatings } from '../ports/public-ratings.port'
import type { GetBrokerProfileInput } from '../../types/use-case-inputs'

export class GetBrokerProfileUseCase {
  constructor(
    private readonly brokerProfileRepository: BrokerProfileRepository,
    private readonly ratings: PublicRatings,
  ) {}

  async execute(input: GetBrokerProfileInput): Promise<ReviewedProfile<PublicBrokerProfile>> {
    const profile = await this.brokerProfileRepository.findPublishedById(input.id)

    if (!profile) {
      throw new BrokerProfileNotFoundError()
    }

    const reviewSummary = await this.ratings.summaryOf('BROKER', {
      id: profile.id,
      tenantId: profile.tenantId,
    })

    return {
      ...toPublicBrokerProfile(profile),
      rating: ratingOfSummary(reviewSummary),
      reviewSummary,
    }
  }
}
