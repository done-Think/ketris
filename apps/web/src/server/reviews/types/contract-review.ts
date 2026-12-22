import type {
  CONTRACT_REVIEW_MOMENTS,
  REVIEWER_TYPES,
} from '@shared/contracts/reviews/contract-review'

export type ReviewerType = (typeof REVIEWER_TYPES)[number]
export type ContractReviewMoment = (typeof CONTRACT_REVIEW_MOMENTS)[number]

export interface ContractReviewTimeline {
  status: string
  startDate: Date
  closedAt: Date | null
}

export interface ContractReviewPeriod {
  key: string
  moment: ContractReviewMoment
  opensAt: Date
}
