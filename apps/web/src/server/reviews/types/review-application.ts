import type { UserRole } from '@server/auth/domain/user.entity'

import type { ReviewCriterion, ReviewScoreInput } from './review'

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

export interface AuthoredReviewQuery {
  reviewId: string
  authorUserId: string
  tenantId: string | null
}

export interface ReviewParticipation {
  tenantId: string
  subject: ReviewSubject
  criteria: ReviewCriterion[]
  completedAt: Date | null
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
  createdAt: Date
  updatedAt: Date
}

export interface NewReview {
  tenantId: string
  authorUserId: string
  authorRole: UserRole
  subject: ReviewSubject
  source: ReviewSource
  scores: ReviewScoreInput[]
  comment: string | null
}

export interface ReviewChanges {
  id: string
  tenantId: string
  authorUserId: string
  scores: ReviewScoreInput[]
  comment: string | null
  changedFields: ReviewChangedField[]
}

export interface ReviewView {
  id: string
  subject: ReviewSubject
  source: ReviewSource
  status: ReviewStatus
  score: number | null
  scores: ReviewScoreInput[]
  comment: string | null
  createdAt: Date
  updatedAt: Date
  editableUntil: Date
}

export interface CreateReviewInput {
  actor: ReviewActor
  source: ReviewSource
  scores: ReviewScoreInput[]
  comment?: string | null
}

export interface UpdateReviewInput {
  actor: ReviewActor
  reviewId: string
  scores: ReviewScoreInput[]
  comment?: string | null
}
