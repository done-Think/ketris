import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { MaintenanceTicketRatingInput, ReviewView } from '../../types/maintenance-review'
import { loadTicket } from '../maintenance-ticket-context'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import type { MaintenanceTicketReviews } from '../ports/maintenance-ticket-reviews.port'

export class RateMaintenanceTicketUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly reviews: MaintenanceTicketReviews,
  ) {}

  async execute(input: MaintenanceTicketRatingInput): Promise<ReviewView> {
    await loadTicket(this.repository, input, input.ticketId)
    return this.reviews.create({
      actor: reviewActorOf(input),
      ticketId: input.ticketId,
      scores: input.scores,
      comment: input.comment,
    })
  }
}
