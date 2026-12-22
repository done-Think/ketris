import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import { startsLowRatingStreak, trailingLowRatings } from '../domain/maintenance-low-rating-policy'
import type { ProviderReviewChange } from '../types/maintenance-review'
import type { MaintenanceEvents } from './ports/maintenance-events.port'
import type { MaintenanceProviderAlerts } from './ports/maintenance-provider-alerts.port'
import type { MaintenanceProviderReviews } from './ports/maintenance-provider-reviews.port'

export class ProviderLowRatingAlerts implements MaintenanceProviderAlerts {
  constructor(
    private readonly reviews: MaintenanceProviderReviews,
    private readonly events: MaintenanceEvents,
    private readonly failures: FailureReporter,
  ) {}

  async reviewChanged(change: ProviderReviewChange): Promise<void> {
    try {
      const trail = await this.reviews.averages(change.tenantId, change.providerId)
      if (!startsLowRatingStreak(trail, change)) return

      await this.events.providerRatedLow(
        change.providerId,
        trailingLowRatings(trail.map(({ average }) => average)),
      )
    } catch (error) {
      this.failures.report({ module: 'maintenance', operation: 'provider_low_rating_alert', error })
    }
  }
}
