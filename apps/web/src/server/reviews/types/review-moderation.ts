import type { ReviewContentFlag } from '@shared/contracts/reviews/review-content-filter'
import type { z } from 'zod'
import type {
  ReceivedReviewFilter,
  ReceivedReviewSubject,
  ReviewCommentVisibility,
  ReviewDisputeOutcome,
  ReviewModerationAction,
  ReviewModerationQueueStatus,
  ReviewModerationReason,
  ReviewModerationStatus,
  PublicReviewSubjectType,
  ReviewNoticeOutcome,
  ReviewReplyStatus,
  ReviewReportReason,
} from '@shared/contracts/reviews/review-moderation'

import type { reviewModerationSourceStatusSchema } from '../schemas/review-moderation.schema'
import type { ReviewerType } from './contract-review'
import type { ReviewScoreInput } from './review'
import type {
  ReviewActor,
  ReviewRecord,
  ReviewSourceType,
  ReviewSubjectType,
} from './review-application'

export type {
  ReceivedReviewFilter,
  ReceivedReviewSubject,
  ReviewCommentVisibility,
  ReviewContentFlag,
  ReviewDisputeOutcome,
  ReviewModerationAction,
  ReviewModerationQueueStatus,
  ReviewModerationReason,
  ReviewModerationStatus,
  ReviewReplyStatus,
  ReviewReportReason,
}

export type ReviewModeratedOutcome = ReviewNoticeOutcome
export type PublicReplyAuthor = PublicReviewSubjectType
export type PublicCommentSubjectType = PublicReviewSubjectType

export interface ReviewModerationFields {
  commentVisibility: ReviewCommentVisibility
  contentFlags: ReviewContentFlag[]
  moderationStatus: ReviewModerationStatus
  receivedNoticeAt: Date | null
}

export type ReviewFilterResult = Pick<ReviewModerationFields, 'contentFlags' | 'moderationStatus'>

export type ReviewModerationChange = ReviewFilterResult &
  Pick<ReviewModerationFields, 'receivedNoticeAt'>

export interface ReplyFilterResult {
  contentFlags: ReviewContentFlag[]
  moderationStatus: ReviewReplyStatus
}

export interface ReviewReplyRecord {
  authorUserId: string | null
  body: string
  contentFlags: ReviewContentFlag[]
  moderationStatus: ReviewReplyStatus
  createdAt: Date
  updatedAt: Date
}

export interface ReviewDisputeRecord {
  requestedById: string | null
  reason: ReviewReportReason
  details: string
  outcome: ReviewDisputeOutcome | null
  decidedAt: Date | null
  createdAt: Date
}

export interface ReceivedReviewRecord extends ReviewRecord {
  reviewerType: ReviewerType | null
  subjectName: string
  subjectActive: boolean
  reply: ReviewReplyRecord | null
  dispute: ReviewDisputeRecord | null
}

export interface ReceivedReviewsScope {
  tenantId: string
  subjectTypes: PublicCommentSubjectType[]
  subjectBrokerId: string | null
}

export interface ReceivedReviewsQuery extends ReceivedReviewsScope {
  filter: ReceivedReviewFilter
  page: number
  pageSize: number
}

export interface ReceivedReviewsPage {
  items: ReceivedReviewRecord[]
  total: number
}

export interface ListReceivedReviewsInput {
  actor: ReviewActor
  subject: ReceivedReviewSubject
  filter: ReceivedReviewFilter
  page: number
  pageSize: number
}

export interface ReviewReplyView {
  body: string
  moderationStatus: ReviewReplyStatus
  createdAt: Date
  updatedAt: Date
  editableUntil: Date
}

export interface ReviewDisputeView {
  reason: ReviewReportReason
  details: string
  createdAt: Date
  decidedAt: Date | null
  outcome: ReviewDisputeOutcome | null
}

export interface ReceivedReviewPermissions {
  reply: boolean
  editReply: boolean
  dispute: boolean
}

export interface ReceivedReviewView {
  id: string
  subjectType: ReviewSubjectType
  subjectName: string
  reviewerType: ReviewerType | null
  sourceType: ReviewSourceType
  score: number | null
  comment: string | null
  commentHidden: boolean
  commentPublic: boolean
  createdAt: Date
  reply: ReviewReplyView | null
  dispute: ReviewDisputeView | null
  permissions: ReceivedReviewPermissions
}

export interface PageView<Item> {
  items: Item[]
  total: number
  page: number
  pageSize: number
}

export interface ReviewReplyInput {
  actor: ReviewActor
  reviewId: string
  body: string
}

export interface NewReviewReply extends ReplyFilterResult {
  tenantId: string
  reviewId: string
  authorUserId: string
  body: string
}

export interface ReviewReplyChange extends ReplyFilterResult {
  tenantId: string
  reviewId: string
  updatedById: string
  body: string
}

export interface ReviewDisputeInput {
  actor: ReviewActor
  reviewId: string
  reason: ReviewReportReason
  details: string
}

export interface NewReviewDispute {
  tenantId: string
  reviewId: string
  requestedById: string
  reason: ReviewReportReason
  details: string
}

export interface PublicCommentSubject {
  type: PublicCommentSubjectType
  id: string
  tenantId: string
}

export interface PublicReviewCommentsQuery {
  subject: PublicCommentSubject
  page: number
  pageSize: number
}

export interface PublicReviewCommentRecord {
  id: string
  subjectType: PublicCommentSubjectType
  subjectBrokerId: string | null
  reviewerType: ReviewerType | null
  sourceType: ReviewSourceType
  scores: ReviewScoreInput[]
  comment: string
  createdAt: Date
  edited: boolean
  reply: Pick<ReviewReplyRecord, 'authorUserId' | 'body' | 'createdAt'> | null
}

export interface PublicReviewCommentsPage {
  items: PublicReviewCommentRecord[]
  total: number
}

export interface PublicReviewReplyView {
  body: string
  createdAt: Date
  author: PublicReplyAuthor
}

export interface PublicReviewCommentView {
  id: string
  reviewerType: ReviewerType | null
  sourceType: ReviewSourceType
  score: number | null
  comment: string
  createdAt: Date
  edited: boolean
  reply: PublicReviewReplyView | null
}

export interface ReviewReportInput {
  reviewId: string
  clientAddress: string
  reason: ReviewReportReason
  details: string | null
}

export interface NewReviewReport {
  tenantId: string
  reviewId: string
  reporterKey: string
  reason: ReviewReportReason
  details: string | null
}

export interface ReviewReportTarget {
  reviewId: string
  tenantId: string
  subject: PublicCommentSubject
}

export interface ReviewModerationQueueQuery {
  status: ReviewModerationQueueStatus
  page: number
  pageSize: number
}

export interface ModerationReportRecord {
  id: string
  reason: ReviewReportReason
  details: string | null
  resolvedAt: Date | null
}

export interface ModerationDecisionRecord {
  id: string
  moderatorName: string
  action: ReviewModerationAction
  reason: ReviewModerationReason
  note: string | null
  previousStatus: ReviewModerationStatus
  createdAt: Date
}

export interface ModerationReviewRecord {
  id: string
  tenantId: string
  tenantName: string
  invitationId: string | null
  subjectType: ReviewSubjectType
  subjectName: string
  reviewerType: ReviewerType | null
  sourceType: ReviewSourceType
  scores: ReviewScoreInput[]
  comment: string | null
  contentFlags: ReviewContentFlag[]
  commentVisibility: ReviewCommentVisibility
  moderationStatus: ReviewModerationStatus
  receivedNoticeAt: Date | null
  createdAt: Date
  updatedAt: Date
  reply: Pick<ReviewReplyRecord, 'body' | 'contentFlags' | 'moderationStatus' | 'updatedAt'> | null
  dispute: ReviewDisputeRecord | null
  reports: ModerationReportRecord[]
  decisions: ModerationDecisionRecord[]
}

export interface ModerationGroupRecord<
  Primary extends ModerationReviewRecord = ModerationReviewRecord,
> {
  primary: Primary
  members: ModerationReviewRecord[]
}

export interface ModerationQueueEntry {
  group: ModerationGroupRecord
  since: Date
}

export interface ModerationQueuePage {
  items: ModerationQueueEntry[]
  total: number
}

export type ReviewModerationSourceStatus = z.infer<typeof reviewModerationSourceStatusSchema>

export interface ModerationReviewSource {
  type: ReviewSourceType
  occurredAt: Date | null
  label: string | null
  status: ReviewModerationSourceStatus | null
}

export interface ModerationReviewDetailRecord extends ModerationReviewRecord {
  authorName: string | null
  source: ModerationReviewSource
}

export type ModerationQueueReason =
  | { kind: 'FILTER'; flags: ReviewContentFlag[] }
  | { kind: 'REPLY_FILTER'; flags: ReviewContentFlag[] }
  | { kind: 'DISPUTE'; reason: ReviewReportReason }
  | { kind: 'REPORTS'; count: number; reasons: ReviewReportReason[] }

export interface ModerationSubjectView {
  reviewId: string
  subjectType: ReviewSubjectType
  subjectName: string
}

export interface ModerationQueueItemView {
  reviewId: string
  tenantName: string
  subjectType: ReviewSubjectType
  subjectName: string
  subjects: ModerationSubjectView[]
  reviewerType: ReviewerType | null
  score: number | null
  excerpt: string | null
  reasons: ModerationQueueReason[]
  since: Date
  moderationStatus: ReviewModerationStatus
  lastDecision: ModerationDecisionRecord | null
}

export interface ModerationReportGroup {
  reason: ReviewReportReason
  count: number
  details: string[]
}

export interface ModerationReviewDetailView {
  reviewId: string
  tenantName: string
  subjectType: ReviewSubjectType
  subjectName: string
  authorName: string | null
  reviewerType: ReviewerType | null
  source: ModerationReviewSource
  scores: ReviewScoreInput[]
  score: number | null
  comment: string | null
  contentFlags: ReviewContentFlag[]
  commentVisibility: ReviewCommentVisibility
  moderationStatus: ReviewModerationStatus
  createdAt: Date
  updatedAt: Date
  reply: ModerationReviewRecord['reply']
  dispute: ReviewDisputeView | null
  reports: ModerationReportGroup[]
  pendingReports: number
  decisions: ModerationDecisionRecord[]
  allowedActions: ReviewModerationAction[]
  group: ModerationGroupMemberView[]
}

export interface ModerationGroupMemberView extends ModerationSubjectView {
  moderationStatus: ReviewModerationStatus
  reply: ModerationReviewRecord['reply']
  dispute: ReviewDisputeView | null
  reports: ModerationReportGroup[]
  pendingReports: number
  decisions: ModerationDecisionRecord[]
  allowedActions: ReviewModerationAction[]
}

export interface ModerationState {
  moderationStatus: ReviewModerationStatus
  hasComment: boolean
  replyStatus: ReviewReplyStatus | null
  openDispute: boolean
  pendingReports: number
}

export interface ModerationTransition {
  reviewStatus: ReviewModerationStatus | null
  replyStatus: ReviewReplyStatus | null
  disputeOutcome: ReviewDisputeOutcome | null
}

export interface ModerationMemberChange {
  reviewId: string
  previousStatus: ReviewModerationStatus
  previousUpdatedAt: Date
  previousReplyUpdatedAt: Date | null
  reviewStatus: ReviewModerationStatus | null
  replyStatus: ReviewReplyStatus | null
  disputeOutcome: ReviewDisputeOutcome | null
  resolvedReportIds: string[]
  receivedNoticeAt: Date | null
}

export interface ModerationPlan {
  targetId: string
  changes: ModerationMemberChange[]
  authorOutcome: ReviewModeratedOutcome | null
  resultStatus: ReviewModerationStatus
}

export interface DecideReviewModerationInput {
  moderatorId: string
  reviewId: string
  action: ReviewModerationAction
  reason: ReviewModerationReason
  note?: string | null
}

export interface ModerationDecisionCommand {
  targetId: string
  tenantId: string
  moderatorId: string
  action: ReviewModerationAction
  reason: ReviewModerationReason
  note: string | null
  changes: ModerationMemberChange[]
  decidedAt: Date
}

export interface ModerationDecisionResult {
  decision: ModerationDecisionRecord
  closedDisputeReviewIds: string[]
}

export interface ModerationDecisionView {
  decision: ModerationDecisionRecord
  moderationStatus: ReviewModerationStatus
}

export interface ReviewReceivedEvent {
  reviewId: string
  score: number | null
}

export interface ReviewDisputeDecidedEvent {
  reviewId: string
  outcome: ReviewDisputeOutcome
}

export interface ReviewModeratedEvent {
  reviewId: string
  outcome: ReviewModeratedOutcome
}

export interface ReviewModerationSummary {
  pending: number
}

export type ReviewVisibilityFacts = Pick<ReviewRecord, 'status' | 'moderationStatus'>

export type ReviewCommentFacts = ReviewVisibilityFacts &
  Pick<ReviewRecord, 'commentVisibility' | 'comment'> & { subject: { type: ReviewSubjectType } }

export type ReviewResponseTarget = Pick<
  ReceivedReviewRecord,
  | 'tenantId'
  | 'subject'
  | 'status'
  | 'moderationStatus'
  | 'commentVisibility'
  | 'comment'
  | 'subjectActive'
>

export interface SubjectCommentView {
  comment: string | null
  commentHidden: boolean
}
