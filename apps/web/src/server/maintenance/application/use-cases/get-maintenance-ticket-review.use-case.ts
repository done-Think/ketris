import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { SourceReviewView } from '../../types/maintenance-review'
import type { MaintenanceTicketInput } from '../../types/use-case-inputs'
import { loadTicket } from '../maintenance-ticket-context'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import type { MaintenanceTicketReviews } from '../ports/maintenance-ticket-reviews.port'

export class GetMaintenanceTicketReviewUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly reviews: MaintenanceTicketReviews,
  ) {}

  async execute(input: MaintenanceTicketInput): Promise<SourceReviewView> {
    await loadTicket(this.repository, input, input.ticketId)
    return this.reviews.find(reviewActorOf(input), input.ticketId)
  }
}
