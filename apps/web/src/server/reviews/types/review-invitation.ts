import type { UserRole } from '@server/auth/domain/user.entity'

import type { ReviewScoreInput } from './review'
import type { ReviewRecord, ReviewView } from './review-application'
import type {
  ReviewModerationChange,
  ReviewModerationFields,
  ReviewModerationStatus,
} from './review-moderation'

export type ReviewInvitationState = 'OPEN' | 'REVIEWED' | 'CLOSED'

export type VisitReviewSubjectType = 'BROKER' | 'AGENCY'

export interface VisitReviewInvitationRequest {
  tenantId: string
  visitId: string
  brokerId: string
  recipientName: string
  email: string | null
  phone: string
  propertyLabel: string | null
  visitAt: Date
  actorUserId: string
}

export interface ReviewInvitationAccount {
  id: string
  role: UserRole
}

export interface ReviewInvitationToken {
  token: string
  tokenHash: string
}

export interface NewReviewInvitation {
  id: string
  tenantId: string
  visitId: string
  brokerId: string
  recipientUserId: string | null
  recipientName: string
  email: string | null
  phone: string
  contactKey: string
  propertyLabel: string | null
  tokenHash: string
  visitAt: Date
  expiresAt: Date
  createdById: string
}

export interface ReviewInvitationRecord {
  id: string
  tenantId: string
  visitId: string
  brokerId: string
  brokerName: string
  agencyName: string
  recipientUserId: string | null
  recipientName: string
  email: string | null
  phone: string
  propertyLabel: string | null
  visitAt: Date
  expiresAt: Date
  canceledAt: Date | null
  createdAt: Date
  reviews: ReviewRecord[]
}

export interface RecentContactInvitationQuery {
  tenantId: string
  brokerId: string
  contactKey: string
  since: Date
}

export interface ReviewInvitationChange {
  tenantId: string
  visitId: string
  actorUserId: string
}

export interface InvitationReviewInput {
  token: string
  broker: ReviewScoreInput[]
  agency: ReviewScoreInput[]
  comment?: string | null
}

export interface NewInvitationReview {
  subjectType: VisitReviewSubjectType
  subjectId: string
  scores: ReviewScoreInput[]
}

export interface InvitationReviewsCreation {
  invitation: ReviewInvitationRecord
  reviews: NewInvitationReview[]
  comment: string | null
  moderation: ReviewModerationFields
}

export interface InvitationReviewChange {
  id: string
  scores: ReviewScoreInput[]
  moderation: ReviewModerationChange
}

export interface InvitationReviewsChange {
  invitation: ReviewInvitationRecord
  reviews: InvitationReviewChange[]
  comment: string | null
}

export interface InvitationParty {
  name: string
  reviewScores: ReviewScoreInput[] | null
}

export interface InvitationReviewView {
  state: ReviewInvitationState
  recipientName: string
  propertyLabel: string | null
  visitAt: Date
  reviewableUntil: Date
  editableUntil: Date | null
  canEdit: boolean
  criteria: { broker: readonly string[]; agency: readonly string[] }
  broker: InvitationParty
  agency: InvitationParty
  comment: string | null
  commentPublic: boolean
  moderationStatus: ReviewModerationStatus | null
}

export interface InvitationReviewResult {
  broker: ReviewView
  agency: ReviewView
}

export interface VisitReviewInvitationView {
  state: ReviewInvitationState
  maskedEmail: string | null
  phone: string
  token: string
  expiresAt: Date
  createdAt: Date
}
