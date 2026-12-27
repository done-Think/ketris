import type { UserRole } from '@server/auth/domain/user.entity'
import type {
  ContractReviewMoment,
  ContractReviewPeriod,
  ReviewerType,
} from '@server/reviews/public/contract-review-period'
import type {
  ReviewActor,
  ReviewCriterion,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
} from '@server/reviews/public/reviews-container'

import type { ContractPartyRole, ContractStatus } from './contract'
import type { GetContractInput } from './use-case-inputs'

export type {
  ContractReviewMoment,
  ContractReviewPeriod,
  ReviewActor,
  ReviewCriterion,
  ReviewerType,
  ReviewParticipation,
  ReviewScoreInput,
  ReviewView,
  SourceReviewView,
}

export interface ContractRatingInput extends GetContractInput {
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface ContractReviewView extends SourceReviewView {
  optionalCriteria: ReviewCriterion[]
  period: { key: string; moment: ContractReviewMoment } | null
  reviewerType: ReviewerType | null
}

export interface ContractReviewPrompt {
  contractId: string
  contractCode: string
  propertyTitle: string
  agencyName: string
  period: string
  moment: ContractReviewMoment
  reviewableUntil: Date
}

export interface ContractReviewCreation {
  actor: ReviewActor
  contractId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface ContractReviewChange {
  actor: ReviewActor
  reviewId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface ContractReviewerAccount {
  userId: string
  partyRole: ContractPartyRole
  userRole: UserRole
  userTenantId: string
}

export interface ContractReviewCandidate {
  contractId: string
  tenantId: string
  status: ContractStatus
  startDate: Date
  closedAt: Date | null
  reviewers: ContractReviewerAccount[]
}

export interface ContractReviewNoticeDue {
  tenantId: string
  contractId: string
  userId: string
  userTenantId: string
  period: string
  moment: ContractReviewMoment
}

export interface ReviewableContractsQuery {
  userId: string
  tenantId: string | null
  closedSince: Date
}

export interface ContractReviewPeriodNotices {
  notifyOpenPeriods(now: Date): Promise<number>
}

export interface ContractReviewNotifier {
  reviewOpen(notice: ContractReviewNoticeDue): Promise<void>
}
