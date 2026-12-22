import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { MaintenanceTicketRatingInput, ReviewView } from '../../types/maintenance-review'
import { loadTicket } from '../maintenance-ticket-context'
import type { MaintenanceProviderAlerts } from '../ports/maintenance-provider-alerts.port'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import type { MaintenanceTicketReviews } from '../ports/maintenance-ticket-reviews.port'

export class RateMaintenanceTicketUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly reviews: MaintenanceTicketReviews,
    private readonly alerts?: MaintenanceProviderAlerts,
  ) {}

  async execute(input: MaintenanceTicketRatingInput): Promise<ReviewView> {
    const ticket = await loadTicket(this.repository, input, input.ticketId)
    const review = await this.reviews.create({
      actor: reviewActorOf(input),
      ticketId: input.ticketId,
      scores: input.scores,
      comment: input.comment,
    })
    await this.alerts?.reviewChanged({
      tenantId: ticket.tenantId,
      providerId: review.subject.id,
      reviewId: review.id,
      previousAverage: null,
    })
    return review
  }
}
