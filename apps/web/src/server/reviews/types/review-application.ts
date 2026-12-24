import type { UserRole } from '@server/auth/domain/user.entity'

import type { ContractReviewPeriod, ReviewerType } from './contract-review'
import type { ReviewCriterion, ReviewRating, ReviewScoreInput } from './review'
import type {
  ReviewCommentVisibility,
  ReviewContentFlag,
  ReviewModerationChange,
  ReviewModerationFields,
  ReviewModerationStatus,
} from './review-moderation'

export type ReviewSubjectType = 'AGENCY' | 'BROKER' | 'MAINTENANCE_PROVIDER'
export type ReviewSourceType = 'VISIT' | 'CONTRACT' | 'MAINTENANCE_TICKET'
export type ReviewStatus = 'PUBLISHED' | 'HIDDEN'
export type ReviewChangedField = 'scores' | 'comment'

export interface ReviewSubject {
  type: ReviewSubjectType
  id: string
}

export interface ReviewSource {
  type: ReviewSourceType
  id: string
}

export interface ReviewActor {
  userId: string
  role: UserRole
  tenantId: string
}

export interface ReviewAuthorScope {
  authorUserId: string
  tenantId: string | null
}

export interface AuthoredReviewQuery extends ReviewAuthorScope {
  reviewId: string
}

export interface AuthoredSourceReviewQuery extends ReviewAuthorScope {
  source: ReviewSource
  subjectType: ReviewSubjectType
  contractPeriod: string | null
}

export interface AuthoredSourceReview {
  record: ReviewRecord
  removed: boolean
}

export interface ReviewParticipation {
  tenantId: string
  subject: ReviewSubject | null
  criteria: ReviewCriterion[]
  completedAt: Date | null
  optionalCriteria?: ReviewCriterion[]
  reviewerType?: ReviewerType
  period?: ContractReviewPeriod | null
}

export interface ReviewCriteriaRule {
  required: ReviewCriterion[]
  optional: ReviewCriterion[]
}

export interface ReviewRecord {
  id: string
  tenantId: string
  authorUserId: string | null
  authorRole: UserRole
  subject: ReviewSubject
  source: ReviewSource
  status: ReviewStatus
  comment: string | null
  scores: ReviewScoreInput[]
  moderationStatus: ReviewModerationStatus
  commentVisibility: ReviewCommentVisibility
  contentFlags: ReviewContentFlag[]
  moderatedAt: Date | null
  receivedNoticeAt: Date | null
  openDispute: boolean
  createdAt: Date
  updatedAt: Date
}

export interface NewReview {
  tenantId: string
  authorUserId: string
  authorRole: UserRole
  subject: ReviewSubject
  source: ReviewSource
  reviewerType: ReviewerType | null
  contractPeriod: string | null
  scores: ReviewScoreInput[]
  comment: string | null
  moderation: ReviewModerationFields
}

export interface ReviewChanges {
  id: string
  tenantId: string
  authorUserId: string
  scores: ReviewScoreInput[]
  comment: string | null
  changedFields: ReviewChangedField[]
  moderation: ReviewModerationChange
}

export interface ReviewView {
  id: string
  subject: ReviewSubject
  source: ReviewSource
  status: ReviewStatus
  score: number | null
  scores: ReviewScoreInput[]
  comment: string | null
  commentPublic: boolean
  moderationStatus: ReviewModerationStatus
  createdAt: Date
  updatedAt: Date
  editableUntil: Date
  canEdit: boolean
}

export interface CreateReviewInput {
  actor: ReviewActor
  source: ReviewSource
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface SourceReviewInput {
  actor: ReviewActor
  source: ReviewSource
}

export interface SourceReviewView {
  criteria: ReviewCriterion[]
  reviewableUntil: Date | null
  canReview: boolean
  review: ReviewView | null
}

export interface UpdateReviewInput {
  actor: ReviewActor
  reviewId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface SubjectScores {
  subjectId: string
  reviewScores: number[][]
}

export interface PublishedReview {
  id: string
  sourceId: string
  scores: ReviewScoreInput[]
  createdAt: Date
}

export interface SubjectReviews {
  subjectId: string
  reviews: PublishedReview[]
}

export interface CriterionRating {
  criterion: ReviewCriterion
  average: number | null
  count: number
}

export interface SubjectReviewSummary {
  subjectId: string
  rating: ReviewRating
  sourceCount: number
  criteria: CriterionRating[]
  reviewAverages: number[]
}

export interface ReviewAverage {
  reviewId: string
  average: number
}

export interface SubjectReviewAveragesInput {
  tenantId: string
  subject: ReviewSubject
}

export interface SubjectScoresQuery {
  tenantId: string
  subjectType: ReviewSubjectType
  subjectIds: string[]
}

export interface TenantReviewRatingsInput {
  actor: ReviewActor
  subjectType: ReviewSubjectType
  subjectIds: string[]
}

export interface PublicReviewRatingsInput {
  tenantId: string
  subjectType: ReviewSubjectType
  subjectIds: string[]
}

export interface PublicSubjectRef {
  id: string
  tenantId: string
}

export interface PublicSubjectsQuery {
  subjectType: Extract<ReviewSubjectType, 'AGENCY' | 'BROKER'>
  subjects: PublicSubjectRef[]
}

export interface ReviewerTypeRating {
  type: ReviewerType
  rating: ReviewRating | null
  count: number
}

export interface PublicReviewSummary {
  rating: ReviewRating
  distribution: number[]
  reviewerTypes: ReviewerTypeRating[]
  criteria: CriterionRating[]
}

export interface PublicSubjectReview {
  reviewerType: ReviewerType | null
  sourceType: ReviewSourceType
  scores: ReviewScoreInput[]
}

export interface PublicSubjectReviewsQuery {
  subjectType: PublicSubjectsQuery['subjectType']
  subject: PublicSubjectRef
}

export interface SubjectRating {
  subjectId: string
  rating: ReviewRating
}

export interface PublicSubjectRating {
  subjectId: string
  rating: ReviewRating | null
}

export interface ReviewComment {
  id: string
  comment: string
  authorRole: UserRole
  scores: number[]
  createdAt: Date
}

export interface ReviewCommentsQuery {
  tenantId: string
  subject: ReviewSubject
  limit: number
}

export interface ListReviewCommentsInput {
  actor: ReviewActor
  subject: ReviewSubject
  limit?: number
}

export interface ReviewCommentView {
  id: string
  comment: string
  authorRole: UserRole
  score: number | null
  createdAt: Date
}
