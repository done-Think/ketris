import type {
  ReviewActor,
  ReviewCriterion,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
  SubjectReviewSummary,
} from '@server/reviews/public/reviews-container'

import type { MaintenanceProviderRecord } from './maintenance-provider'
import type { MaintenanceTicketInput } from './use-case-inputs'

export type {
  ReviewActor,
  ReviewCriterion,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
  SubjectReviewSummary,
}

export interface MaintenanceProviderRating {
  average: number | null
  reviewCount: number
  reviewedTicketCount: number
  lowRatingAlert: boolean
}

export interface MaintenanceProviderListItem extends MaintenanceProviderRecord {
  rating: MaintenanceProviderRating | null
}

export interface MaintenanceProviderListPage {
  items: MaintenanceProviderListItem[]
  totalCount: number
  page: number
  pageSize: number
}

export interface MaintenanceProviderCandidate {
  id: string
  name: string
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
