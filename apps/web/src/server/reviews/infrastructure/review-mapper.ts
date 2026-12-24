import { headlineFirst } from '../domain/review-headline'
import type {
  ReviewRecord,
  ReviewSource,
  ReviewSubject,
  ReviewSubjectType,
} from '../types/review-application'
import type {
  ReviewRow,
  ReviewSourceColumns,
  ReviewSubjectColumns,
  ReviewSubjectFilter,
} from '../types/review-persistence'

export const reviewInclude = {
  scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
  dispute: { select: { decidedAt: true } },
} as const

function required(id: string | null, field: string): string {
  if (!id) throw new Error(`Review row without ${field}.`)
  return id
}

export function subjectColumns(subject: ReviewSubject, tenantId: string): ReviewSubjectColumns {
  if (subject.type === 'AGENCY' && subject.id !== tenantId)
    throw new Error('An agency review must belong to the reviewed agency.')

  return {
    subjectType: subject.type,
    subjectBrokerId: subject.type === 'BROKER' ? subject.id : null,
    subjectProviderId: subject.type === 'MAINTENANCE_PROVIDER' ? subject.id : null,
  }
}

export function subjectFilter(
  subjectType: ReviewSubjectType,
  subjectIds: readonly string[],
): ReviewSubjectFilter {
  if (subjectType === 'BROKER') return { subjectType, subjectBrokerId: { in: [...subjectIds] } }
  if (subjectType === 'MAINTENANCE_PROVIDER')
    return { subjectType, subjectProviderId: { in: [...subjectIds] } }

  return { subjectType }
}

export function sourceColumns(source: ReviewSource): ReviewSourceColumns {
  return {
    sourceType: source.type,
    sourceVisitId: source.type === 'VISIT' ? source.id : null,
    sourceContractId: source.type === 'CONTRACT' ? source.id : null,
    sourceMaintenanceTicketId: source.type === 'MAINTENANCE_TICKET' ? source.id : null,
  }
}

export function subjectIdOf(
  row: Pick<ReviewRow, 'tenantId' | 'subjectType' | 'subjectBrokerId' | 'subjectProviderId'>,
): string {
  if (row.subjectType === 'AGENCY') return row.tenantId
  if (row.subjectType === 'BROKER') return required(row.subjectBrokerId, 'subjectBrokerId')

  return required(row.subjectProviderId, 'subjectProviderId')
}

export function sourceIdOf(
  row: Pick<
    ReviewRow,
    'sourceType' | 'sourceVisitId' | 'sourceContractId' | 'sourceMaintenanceTicketId'
  >,
): string {
  if (row.sourceType === 'VISIT') return required(row.sourceVisitId, 'sourceVisitId')
  if (row.sourceType === 'CONTRACT') return required(row.sourceContractId, 'sourceContractId')

  return required(row.sourceMaintenanceTicketId, 'sourceMaintenanceTicketId')
}

export function toReviewRecord(row: ReviewRow): ReviewRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    authorUserId: row.authorUserId,
    authorRole: row.authorRole,
    subject: { type: row.subjectType, id: subjectIdOf(row) },
    source: { type: row.sourceType, id: sourceIdOf(row) },
    status: row.status,
    comment: row.comment,
    scores: headlineFirst(row.scores.map(({ criterion, score }) => ({ criterion, score }))),
    moderationStatus: row.moderationStatus,
    commentVisibility: row.commentVisibility,
    contentFlags: row.contentFlags,
    moderatedAt: row.moderatedAt,
    receivedNoticeAt: row.receivedNoticeAt,
    openDispute: row.dispute !== null && row.dispute.decidedAt === null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
