import type {
  ContractReviewDTO,
  ContractReviewPromptsResponseDTO,
  ContractReviewRequestDTO,
  ContractReviewResponseDTO,
  ContractReviewStatusDTO,
} from '@shared/types/generated/contracts/dto'

export type ContractReview = ContractReviewDTO
export type ContractReviewStatus = Omit<ContractReviewStatusDTO, 'review'> & {
  review: ContractReview | null
}
export type ContractReviewCriterion = ContractReviewStatusDTO['criteria'][number]
export type ContractReviewPayload = ContractReviewRequestDTO
export type ContractReviewResponse = ContractReviewResponseDTO
export type ContractReviewPromptsResponse = ContractReviewPromptsResponseDTO
export type ContractReviewPrompt = ContractReviewPromptsResponseDTO['prompts'][number]
export type ContractReviewMoment = ContractReviewPrompt['moment']

export type ContractReviewMode = 'create' | 'update'

export interface SaveContractReviewVariables {
  mode: ContractReviewMode
  payload: ContractReviewPayload
}

export interface ContractReviewFormValues {
  scores: Partial<Record<ContractReviewCriterion, number | null>>
  comment: string
}

export type ContractReviewCardState = 'open' | 'reviewed' | 'closed'

export type ContractReviewEditState = 'editable' | 'expired' | 'underReview'

export interface ContractReviewTarget {
  contractId: string
  contractCode: string
  agencyName: string
}

export interface ContractReviewInviteProps {
  agencyName: string
  moment: ContractReviewMoment
  reviewableUntil: string
  testId: string
  onStart: (initialScore?: number) => void
}

export interface ContractReviewCardProps {
  target: ContractReviewTarget
}

export interface ContractReviewDialogProps {
  target: ContractReviewTarget
  status: ContractReviewStatus
  initialScore?: number
  onClose: () => void
}

export interface ContractReviewPromptDialogProps {
  target: ContractReviewTarget
  initialScore?: number
  onClose: () => void
}

export interface ContractReviewDialogState {
  target: ContractReviewTarget
  initialScore?: number
}
