import { ReviewNotFoundError } from '@server/reviews/public/review-errors'

import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { MaintenanceTicketRatingInput, ReviewView } from '../../types/maintenance-review'
import { loadTicket } from '../maintenance-ticket-context'
import type { MaintenanceProviderAlerts } from '../ports/maintenance-provider-alerts.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import type { MaintenanceTicketReviews } from '../ports/maintenance-ticket-reviews.port'

export class UpdateMaintenanceTicketReviewUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly reviews: MaintenanceTicketReviews,
    private readonly alerts?: MaintenanceProviderAlerts,
  ) {}

  async execute(input: MaintenanceTicketRatingInput): Promise<ReviewView> {
    const ticket = await loadTicket(this.repository, input, input.ticketId)
    const actor = reviewActorOf(input)
    const { review } = await this.reviews.find(actor, input.ticketId)
    if (!review) throw new ReviewNotFoundError()

    const updated = await this.reviews.update({
      actor,
      reviewId: review.id,
      scores: input.scores,
      comment: input.comment,
    })
    await this.alerts?.reviewChanged({
      tenantId: ticket.tenantId,
      providerId: updated.subject.id,
      reviewId: updated.id,
      previousAverage: review.score,
    })
    return updated
  }
}
