import type {
  MaintenanceTicketReviewChange,
  MaintenanceTicketReviewCreation,
  ReviewActor,
  ReviewView,
  SourceReviewView,
} from '../../types/maintenance-review'

export interface MaintenanceTicketReviews {
  find(actor: ReviewActor, ticketId: string): Promise<SourceReviewView>
  create(review: MaintenanceTicketReviewCreation): Promise<ReviewView>
  update(change: MaintenanceTicketReviewChange): Promise<ReviewView>
}
