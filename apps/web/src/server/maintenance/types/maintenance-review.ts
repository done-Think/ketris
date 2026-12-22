import type {
  ReviewActor,
  ReviewCriterion,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
} from '@server/reviews/public/reviews-container'

import type { MaintenanceTicketInput } from './use-case-inputs'

export type {
  ReviewActor,
  ReviewCriterion,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
}

export interface MaintenanceTicketRatingInput extends MaintenanceTicketInput {
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface MaintenanceTicketReviewCreation {
  actor: ReviewActor
  ticketId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface MaintenanceTicketReviewChange {
  actor: ReviewActor
  reviewId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}
