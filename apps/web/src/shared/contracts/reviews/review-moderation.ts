export const REVIEW_REPLY_MAX_LENGTH = 1000
export const REVIEW_DISPUTE_DETAILS_MIN_LENGTH = 20
export const REVIEW_DISPUTE_DETAILS_MAX_LENGTH = 1000
export const REVIEW_REPORT_DETAILS_MAX_LENGTH = 500
export const REVIEW_MODERATION_NOTE_MAX_LENGTH = 500
export const REVIEW_REPORTS_PER_HOUR = 5
export const REVIEW_LIST_PAGE_SIZE = 10
export const REVIEW_LIST_MAX_PAGE_SIZE = 50
export const PUBLIC_REVIEW_COMMENTS_PAGE_SIZE = 5

export const REVIEW_REPORT_REASONS = ['OFFENSIVE', 'PERSONAL_DATA', 'FAKE', 'OFF_TOPIC'] as const
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number]

export const REVIEW_MODERATION_STATUSES = [
  'APPROVED',
  'PENDING',
  'COMMENT_HIDDEN',
  'REMOVED',
] as const
export type ReviewModerationStatus = (typeof REVIEW_MODERATION_STATUSES)[number]

export const REVIEW_MODERATION_ACTIONS = [
  'APPROVE',
  'KEEP',
  'HIDE_COMMENT',
  'REMOVE',
  'APPROVE_REPLY',
  'REMOVE_REPLY',
] as const
export type ReviewModerationAction = (typeof REVIEW_MODERATION_ACTIONS)[number]

export const REVIEW_MODERATION_REASONS = [
  'NO_VIOLATION',
  'OFFENSIVE',
  'PERSONAL_DATA',
  'FAKE',
  'OFF_TOPIC',
] as const
export type ReviewModerationReason = (typeof REVIEW_MODERATION_REASONS)[number]

const CLEARING_ACTIONS: readonly ReviewModerationAction[] = ['APPROVE', 'KEEP', 'APPROVE_REPLY']

export function moderationReasonsFor(
  action: ReviewModerationAction,
): readonly ReviewModerationReason[] {
  return CLEARING_ACTIONS.includes(action)
    ? ['NO_VIOLATION']
    : REVIEW_MODERATION_REASONS.filter((reason) => reason !== 'NO_VIOLATION')
}

export function isModerationReasonAllowed(
  action: ReviewModerationAction,
  reason: ReviewModerationReason,
): boolean {
  return moderationReasonsFor(action).includes(reason)
}

export const REVIEWER_TYPES = ['VISITOR', 'RENTER', 'LANDLORD'] as const
export type ReviewerTypeValue = (typeof REVIEWER_TYPES)[number]

export const REVIEW_SOURCE_TYPES = ['VISIT', 'CONTRACT', 'MAINTENANCE_TICKET'] as const
export type ReviewSourceTypeValue = (typeof REVIEW_SOURCE_TYPES)[number]

export const REVIEW_SUBJECT_TYPES = ['AGENCY', 'BROKER', 'MAINTENANCE_PROVIDER'] as const
export type ReviewSubjectTypeValue = (typeof REVIEW_SUBJECT_TYPES)[number]

export const REVIEW_COMMENT_VISIBILITIES = ['TENANT_ONLY', 'PUBLIC'] as const
export type ReviewCommentVisibility = (typeof REVIEW_COMMENT_VISIBILITIES)[number]

export const REVIEW_DISPUTE_OUTCOMES = ['ACCEPTED', 'REJECTED'] as const
export type ReviewDisputeOutcome = (typeof REVIEW_DISPUTE_OUTCOMES)[number]

export const REVIEW_REPLY_STATUSES = ['APPROVED', 'PENDING', 'REMOVED'] as const
export type ReviewReplyStatus = (typeof REVIEW_REPLY_STATUSES)[number]

export const RECEIVED_REVIEW_SUBJECTS = ['agency', 'broker'] as const
export type ReceivedReviewSubject = (typeof RECEIVED_REVIEW_SUBJECTS)[number]

export const RECEIVED_REVIEW_FILTERS = ['all', 'unanswered', 'disputed'] as const
export type ReceivedReviewFilter = (typeof RECEIVED_REVIEW_FILTERS)[number]
export const RECEIVED_REVIEWS_FILTER_PARAM = 'reviews'

export const REVIEW_MODERATION_QUEUE_STATUSES = ['pending', 'decided'] as const
export type ReviewModerationQueueStatus = (typeof REVIEW_MODERATION_QUEUE_STATUSES)[number]

export const REVIEW_NOTICE_OUTCOMES = ['published', 'commentHidden', 'removed'] as const
export type ReviewNoticeOutcome = (typeof REVIEW_NOTICE_OUTCOMES)[number]

export const REVIEW_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export const PUBLIC_REVIEW_SUBJECT_TYPES = ['AGENCY', 'BROKER'] as const
export type PublicReviewSubjectType = (typeof PUBLIC_REVIEW_SUBJECT_TYPES)[number]
