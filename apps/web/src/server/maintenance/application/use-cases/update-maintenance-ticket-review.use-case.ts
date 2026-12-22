import { ReviewNotFoundError } from '@server/reviews/public/review-errors'

import { reviewActorOf } from '../../domain/maintenance-review-policy'
import type { MaintenanceTicketRatingInput, ReviewView } from '../../types/maintenance-review'
import { loadTicket } from '../maintenance-ticket-context'
import type { MaintenanceTicketRepository } from '../ports/maintenance-ticket-repository.port'
import type { MaintenanceTicketReviews } from '../ports/maintenance-ticket-reviews.port'

export class UpdateMaintenanceTicketReviewUseCase {
  constructor(
    private readonly repository: MaintenanceTicketRepository,
    private readonly reviews: MaintenanceTicketReviews,
  ) {}

  async execute(input: MaintenanceTicketRatingInput): Promise<ReviewView> {
    await loadTicket(this.repository, input, input.ticketId)
    const actor = reviewActorOf(input)
    const { review } = await this.reviews.find(actor, input.ticketId)
    if (!review) throw new ReviewNotFoundError()

    return this.reviews.update({
      actor,
      reviewId: review.id,
      scores: input.scores,
      comment: input.comment,
    })
  }
}
