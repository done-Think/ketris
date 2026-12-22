import { ForbiddenError } from '@server/shared/errors'
import { MaintenanceProviderNotFoundError } from '../../domain/errors'
import { canReadProviderRatings, providerRating } from '../../domain/maintenance-provider-ranking'
import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type {
  GetMaintenanceProviderReviewsInput,
  MaintenanceProviderReviewsView,
} from '../../types/maintenance-review'
import type { MaintenanceProviderRepository } from '../ports/maintenance-provider-repository.port'
import type { MaintenanceProviderReviews } from '../ports/maintenance-provider-reviews.port'

export class GetMaintenanceProviderReviewsUseCase {
  constructor(
    private readonly repository: MaintenanceProviderRepository,
    private readonly reviews: MaintenanceProviderReviews,
  ) {}

  async execute(
    input: GetMaintenanceProviderReviewsInput,
  ): Promise<MaintenanceProviderReviewsView> {
    if (!canReadProviderRatings(input, input.actorTenantId)) throw new ForbiddenError()
    const provider = await this.repository.find(input.actorTenantId, input.providerId)
    if (!provider) throw new MaintenanceProviderNotFoundError()

    const reviewer = reviewActorOf(input)
    const [summary] = await this.reviews.summaries(reviewer, [provider.id])
    return {
      rating: providerRating(summary),
      criteria: summary?.criteria ?? [],
      comments: await this.reviews.comments(reviewer, provider.id),
    }
  }
}
