import type {
  MaintenanceTicketReviewDTO,
  MaintenanceTicketReviewRequestDTO,
  MaintenanceTicketReviewResponseDTO,
  MaintenanceTicketReviewStatusDTO,
  ReviewCriterionDTO,
} from '@shared/types/generated/maintenance/dto'

import type { ApiMaintenanceTicket } from './service'

export type ReviewCriterion = ReviewCriterionDTO
export type MaintenanceTicketReview = MaintenanceTicketReviewDTO
export type MaintenanceTicketReviewStatus = Omit<MaintenanceTicketReviewStatusDTO, 'review'> & {
  review: MaintenanceTicketReview | null
}
export type MaintenanceTicketReviewPayload = MaintenanceTicketReviewRequestDTO
export type MaintenanceTicketReviewResponse = MaintenanceTicketReviewResponseDTO

export type MaintenanceTicketReviewMode = 'create' | 'update'

export interface SaveMaintenanceTicketReviewVariables {
  mode: MaintenanceTicketReviewMode
  payload: MaintenanceTicketReviewPayload
}

export interface MaintenanceTicketReviewFormValues {
  scores: Partial<Record<ReviewCriterion, number | null>>
  comment: string
}

export interface MaintenanceTicketReviewCardProps {
  ticket: ApiMaintenanceTicket
}

export interface MaintenanceTicketReviewDialogProps {
  ticket: ApiMaintenanceTicket
  status: MaintenanceTicketReviewStatus
  initialScore?: number
  onClose: () => void
}

export type MaintenanceTicketReviewCardState = 'open' | 'reviewed' | 'closed'

export type MaintenanceProviderRatingTone = 'alert' | 'rated' | 'unrated'
