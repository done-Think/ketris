import type { Prisma } from '@prisma/client'

import type {
  moderationDecisionSelect,
  moderationDetailSelect,
  moderationReviewSelect,
  publicCommentSelect,
  receivedReviewInclude,
} from '../infrastructure/review-moderation-selects'

export type ReviewRow = Prisma.ReviewGetPayload<{
  include: {
    scores: { select: { criterion: true; score: true } }
    dispute: { select: { decidedAt: true } }
  }
}>

export type ReviewSubjectColumns = Pick<
  Prisma.ReviewUncheckedCreateInput,
  'subjectType' | 'subjectBrokerId' | 'subjectProviderId'
>

export type ReviewSourceColumns = Pick<
  Prisma.ReviewUncheckedCreateInput,
  'sourceType' | 'sourceVisitId' | 'sourceContractId' | 'sourceMaintenanceTicketId'
>

export type ReviewSubjectFilter = Pick<
  Prisma.ReviewWhereInput,
  'subjectType' | 'subjectBrokerId' | 'subjectProviderId'
>

export type ReceivedReviewRow = Prisma.ReviewGetPayload<{
  include: typeof receivedReviewInclude
}>

export type PublicCommentRow = Prisma.ReviewGetPayload<{ select: typeof publicCommentSelect }>

export type ModerationDecisionRow = Prisma.ReviewModerationDecisionGetPayload<{
  select: typeof moderationDecisionSelect
}>

export type ModerationReviewRow = Prisma.ReviewGetPayload<{
  select: typeof moderationReviewSelect
}>

export type ModerationDetailRow = Prisma.ReviewGetPayload<{
  select: typeof moderationDetailSelect
}>

export interface ModerationQueueIdRow {
  id: string
  since: Date
}

export interface CountRow {
  total: bigint
}

export interface ModerationGroupKey {
  id: string
  tenantId: string
  invitationId: string | null
}
