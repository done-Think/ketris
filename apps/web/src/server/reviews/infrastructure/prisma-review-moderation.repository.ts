import { Prisma } from '@prisma/client'

import { prisma } from '@server/db/prisma'

import type { ReviewModerationRepository } from '../application/ports/review-moderation-repository.port'
import { ReviewModerationConflictError } from '../domain/errors'
import { moderationGroupOf } from '../domain/review-moderation'
import { PUBLIC_COMMENT_SUBJECT_TYPES } from '../domain/review-visibility'
import type {
  ModerationDecisionCommand,
  ModerationDecisionRecord,
  ModerationDecisionResult,
  ModerationGroupRecord,
  ModerationMemberChange,
  ModerationQueuePage,
  ModerationReviewDetailRecord,
  ReviewModerationQueueQuery,
} from '../types/review-moderation'
import type {
  CountRow,
  ModerationGroupKey,
  ModerationQueueIdRow,
  ModerationReviewRow,
} from '../types/review-persistence'
import {
  toDecisionRecord,
  toModerationDetailRecord,
  toModerationReviewRecord,
} from './review-moderation-mapper'
import {
  moderationDecisionSelect,
  moderationDetailSelect,
  moderationReviewSelect,
} from './review-moderation-selects'

const queueReviewSelect = {
  ...moderationReviewSelect,
  moderationDecisions: { ...moderationReviewSelect.moderationDecisions, take: 1 },
} satisfies Prisma.ReviewSelect

const moderatableWhere = {
  deletedAt: null,
  status: 'PUBLISHED',
  subjectType: { in: [...PUBLIC_COMMENT_SUBJECT_TYPES] },
} satisfies Prisma.ReviewWhereInput

const moderatedSubjects = Prisma.join(
  PUBLIC_COMMENT_SUBJECT_TYPES.map((type) => Prisma.sql`${type}`),
)

const moderatableRow = (alias: string) => Prisma.sql`
  ${Prisma.raw(alias)}."deletedAt" IS NULL
  AND ${Prisma.raw(alias)}."status" = 'PUBLISHED'
  AND ${Prisma.raw(alias)}."subjectType"::text IN (${moderatedSubjects})`

const groupKeyOf = (alias: string) =>
  Prisma.sql`COALESCE(${Prisma.raw(alias)}."invitationId", ${Prisma.raw(alias)}."id")`

const pendingFrom = Prisma.sql`
  FROM "reviews" r
  LEFT JOIN "review_replies" rr ON rr."reviewId" = r."id" AND rr."tenantId" = r."tenantId"
  LEFT JOIN "review_disputes" d ON d."reviewId" = r."id" AND d."tenantId" = r."tenantId"
  WHERE ${moderatableRow('r')}
    AND r."moderationStatus" <> 'REMOVED'
    AND (
      r."moderationStatus" = 'PENDING'
      OR (rr."moderationStatus" = 'PENDING' AND r."moderationStatus" = 'APPROVED')
      OR (d."id" IS NOT NULL AND d."decidedAt" IS NULL)
      OR EXISTS (
        SELECT 1 FROM "review_reports" p
        WHERE p."reviewId" = r."id" AND p."tenantId" = r."tenantId" AND p."resolvedAt" IS NULL
      )
    )`

const pendingSince = Prisma.sql`LEAST(
  CASE WHEN r."moderationStatus" = 'PENDING' THEN r."updatedAt" END,
  CASE WHEN rr."moderationStatus" = 'PENDING' AND r."moderationStatus" = 'APPROVED'
    THEN rr."updatedAt" END,
  CASE WHEN d."decidedAt" IS NULL THEN d."createdAt" END,
  (
    SELECT MIN(p."createdAt") FROM "review_reports" p
    WHERE p."reviewId" = r."id" AND p."tenantId" = r."tenantId" AND p."resolvedAt" IS NULL
  )
)`

const pendingGroups = Prisma.sql`
  SELECT r."tenantId", ${groupKeyOf('r')} AS "groupKey", MIN(${pendingSince}) AS "since"
  ${pendingFrom}
  GROUP BY r."tenantId", ${groupKeyOf('r')}`

const decidedGroups = Prisma.sql`
  SELECT r."tenantId", ${groupKeyOf('r')} AS "groupKey", MAX(m."createdAt") AS "since"
  FROM "reviews" r
  JOIN "review_moderation_decisions" m ON m."reviewId" = r."id" AND m."tenantId" = r."tenantId"
  WHERE ${moderatableRow('r')}
  GROUP BY r."tenantId", ${groupKeyOf('r')}`

const representativeOf = Prisma.sql`(
  SELECT g."id" FROM "reviews" g
  WHERE g."tenantId" = q."tenantId" AND ${groupKeyOf('g')} = q."groupKey" AND ${moderatableRow('g')}
  ORDER BY (g."subjectType" = 'AGENCY') DESC, g."id" ASC
  LIMIT 1
)`

function pageClause(query: ReviewModerationQueueQuery): Prisma.Sql {
  return Prisma.sql`LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`
}

function groupMembersWhere(key: ModerationGroupKey): Prisma.ReviewWhereInput {
  return key.invitationId
    ? { tenantId: key.tenantId, invitationId: key.invitationId, ...moderatableWhere }
    : { id: key.id, tenantId: key.tenantId, ...moderatableWhere }
}

function groupKeyText(key: ModerationGroupKey): string {
  return `${key.tenantId}:${key.invitationId ?? key.id}`
}

function primaryRowOf<Row extends Pick<ModerationReviewRow, 'subjectType'>>(rows: Row[]): Row {
  return rows.find(({ subjectType }) => subjectType === 'AGENCY') ?? rows[0]
}

function changesWith(
  changes: readonly ModerationMemberChange[],
  key: 'reviewStatus' | 'replyStatus' | 'disputeOutcome',
): ModerationMemberChange[] {
  return changes.filter((change) => change[key] !== null)
}

export class PrismaReviewModerationRepository implements ReviewModerationRepository {
  async listQueue(query: ReviewModerationQueueQuery): Promise<ModerationQueuePage> {
    const groups = query.status === 'pending' ? pendingGroups : decidedGroups
    const order =
      query.status === 'pending'
        ? Prisma.sql`ORDER BY q."since" ASC, "id" ASC`
        : Prisma.sql`ORDER BY q."since" DESC, "id" DESC`
    const [ids, total] = await Promise.all([
      prisma.$queryRaw<ModerationQueueIdRow[]>`
        SELECT ${representativeOf} AS "id", q."since" FROM (${groups}) q
        ${order} ${pageClause(query)}`,
      this.countGroups(groups),
    ])
    if (ids.length === 0) return { items: [], total }

    const keys = await prisma.review.findMany({
      where: { id: { in: ids.map(({ id }) => id) } },
      select: { id: true, tenantId: true, invitationId: true },
    })
    const rows = await prisma.review.findMany({
      where: { OR: keys.map(groupMembersWhere) },
      select: queueReviewSelect,
    })
    const byGroup = new Map<string, ModerationReviewRow[]>()
    for (const row of rows) {
      const key = groupKeyText(row)
      byGroup.set(key, [...(byGroup.get(key) ?? []), row])
    }
    const keyById = new Map(keys.map((key) => [key.id, groupKeyText(key)]))

    return {
      items: ids.flatMap(({ id, since }) => {
        const members = byGroup.get(keyById.get(id) ?? '') ?? []
        if (members.length === 0) return []
        const records = members.map(toModerationReviewRecord)
        const primary = records.find((record) => record.id === id) ?? records[0]
        return [{ group: moderationGroupOf(primary, records), since }]
      }),
      total,
    }
  }

  async countPending(): Promise<number> {
    return this.countGroups(pendingGroups)
  }

  async findForModeration(reviewId: string): Promise<ModerationGroupRecord | null> {
    const key = await this.groupKey(reviewId)
    if (!key) return null
    const rows = await prisma.review.findMany({
      where: groupMembersWhere(key),
      select: queueReviewSelect,
      orderBy: { id: 'asc' },
    })
    if (rows.length === 0) return null
    return moderationGroupOf(
      toModerationReviewRecord(primaryRowOf(rows)),
      rows.map(toModerationReviewRecord),
    )
  }

  async findDetail(
    reviewId: string,
  ): Promise<ModerationGroupRecord<ModerationReviewDetailRecord> | null> {
    const key = await this.groupKey(reviewId)
    if (!key) return null
    const rows = await prisma.review.findMany({
      where: groupMembersWhere(key),
      select: moderationDetailSelect,
      orderBy: { id: 'asc' },
    })
    if (rows.length === 0) return null
    return moderationGroupOf(
      toModerationDetailRecord(primaryRowOf(rows)),
      rows.map(toModerationReviewRecord),
    )
  }

  async applyDecision(command: ModerationDecisionCommand): Promise<ModerationDecisionResult> {
    const { tenantId, changes, decidedAt } = command

    return prisma.$transaction(async (tx) => {
      for (const change of changesWith(changes, 'reviewStatus')) {
        const { count } = await tx.review.updateMany({
          where: {
            id: change.reviewId,
            tenantId,
            ...moderatableWhere,
            moderationStatus: change.previousStatus,
            updatedAt: change.previousUpdatedAt,
          },
          data: {
            moderationStatus: change.reviewStatus ?? change.previousStatus,
            moderatedAt: decidedAt,
            ...(change.receivedNoticeAt ? { receivedNoticeAt: change.receivedNoticeAt } : {}),
          },
        })
        if (count === 0) throw new ReviewModerationConflictError()
      }
      for (const change of changesWith(changes, 'replyStatus')) {
        const { count } = await tx.reviewReply.updateMany({
          where: {
            reviewId: change.reviewId,
            tenantId,
            moderationStatus: 'PENDING',
            ...(change.previousReplyUpdatedAt ? { updatedAt: change.previousReplyUpdatedAt } : {}),
          },
          data: { moderationStatus: change.replyStatus ?? 'PENDING' },
        })
        if (count === 0) throw new ReviewModerationConflictError()
      }
      const closedDisputeReviewIds: string[] = []
      for (const change of changesWith(changes, 'disputeOutcome')) {
        const { count } = await tx.reviewDispute.updateMany({
          where: { reviewId: change.reviewId, tenantId, decidedAt: null },
          data: { outcome: change.disputeOutcome, decidedAt },
        })
        if (count > 0) closedDisputeReviewIds.push(change.reviewId)
      }
      const resolvedReportIds = changes.flatMap((change) => change.resolvedReportIds)
      if (resolvedReportIds.length > 0)
        await tx.reviewReport.updateMany({
          where: { id: { in: resolvedReportIds }, tenantId, resolvedAt: null },
          data: { resolvedAt: decidedAt },
        })

      const decisions = new Map<string, ModerationDecisionRecord>()
      for (const change of changes) {
        const decision = await tx.reviewModerationDecision.create({
          data: {
            tenantId,
            reviewId: change.reviewId,
            moderatorId: command.moderatorId,
            action: command.action,
            reason: command.reason,
            note: command.note,
            previousStatus: change.previousStatus,
            createdAt: decidedAt,
          },
          select: { ...moderationDecisionSelect, reviewId: true },
        })
        decisions.set(decision.reviewId, toDecisionRecord(decision))
      }
      const decision = decisions.get(command.targetId) ?? [...decisions.values()][0]

      return { decision, closedDisputeReviewIds }
    })
  }

  private async countGroups(groups: Prisma.Sql): Promise<number> {
    const [row] = await prisma.$queryRaw<CountRow[]>`SELECT COUNT(*) AS "total" FROM (${groups}) q`
    return Number(row?.total ?? 0)
  }

  private groupKey(reviewId: string): Promise<ModerationGroupKey | null> {
    return prisma.review.findFirst({
      where: { id: reviewId, ...moderatableWhere },
      select: { id: true, tenantId: true, invitationId: true },
    })
  }
}
