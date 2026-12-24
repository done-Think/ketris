import type { Prisma } from '@prisma/client'

import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'

import type { PublicReviewCommentRepository } from '../application/ports/public-review-comment-repository.port'
import type { ReviewResponseRepository } from '../application/ports/review-response-repository.port'
import {
  ReviewDisputeExistsError,
  ReviewNotFoundError,
  ReviewReplyExistsError,
} from '../domain/errors'
import { PUBLIC_COMMENT_SUBJECT_TYPES } from '../domain/review-visibility'
import type {
  NewReviewDispute,
  NewReviewReply,
  NewReviewReport,
  PublicReviewCommentsPage,
  PublicReviewCommentsQuery,
  ReceivedReviewFilter,
  ReceivedReviewRecord,
  ReceivedReviewsPage,
  ReceivedReviewsQuery,
  ReviewDisputeRecord,
  ReviewReplyChange,
  ReviewReplyRecord,
  ReviewReportTarget,
} from '../types/review-moderation'
import {
  publicCommentSelect,
  receivedReviewInclude,
  reviewDisputeSelect,
  reviewReplySelect,
} from './review-moderation-selects'
import {
  publicSubjectTypeOf,
  replyStatusOf,
  toPublicCommentRecord,
  toReceivedReviewRecord,
} from './review-moderation-mapper'
import { publicCommentWhere, ratedReviewWhere } from './review-visibility-filters'

function receivedFilterWhere(filter: ReceivedReviewFilter): Prisma.ReviewWhereInput {
  if (filter === 'unanswered') {
    const { commentVisibility, comment, moderationStatus } = publicCommentWhere
    return { commentVisibility, comment, moderationStatus, reply: { is: null } }
  }
  if (filter === 'disputed') return { dispute: { isNot: null } }
  return {}
}

export class PrismaReviewResponseRepository
  implements ReviewResponseRepository, PublicReviewCommentRepository
{
  async listReceived(query: ReceivedReviewsQuery): Promise<ReceivedReviewsPage> {
    const where: Prisma.ReviewWhereInput = {
      AND: [
        {
          tenantId: query.tenantId,
          subjectType: { in: query.subjectTypes },
          ...ratedReviewWhere,
          ...(query.subjectBrokerId === null ? {} : { subjectBrokerId: query.subjectBrokerId }),
        },
        receivedFilterWhere(query.filter),
      ],
    }
    const [total, rows] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        include: receivedReviewInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ])

    return { items: rows.map(toReceivedReviewRecord), total }
  }

  async findReceived(tenantId: string, reviewId: string): Promise<ReceivedReviewRecord | null> {
    const row = await prisma.review.findFirst({
      where: { id: reviewId, tenantId, deletedAt: null },
      include: receivedReviewInclude,
    })
    return row ? toReceivedReviewRecord(row) : null
  }

  async createReply(reply: NewReviewReply): Promise<ReviewReplyRecord> {
    try {
      const row = await prisma.reviewReply.create({
        data: {
          tenantId: reply.tenantId,
          reviewId: reply.reviewId,
          authorUserId: reply.authorUserId,
          updatedById: reply.authorUserId,
          body: reply.body,
          contentFlags: reply.contentFlags,
          moderationStatus: reply.moderationStatus,
        },
        select: reviewReplySelect,
      })
      return { ...row, moderationStatus: replyStatusOf(row.moderationStatus) }
    } catch (error) {
      if (uniqueViolation(error) !== null) throw new ReviewReplyExistsError()
      throw error
    }
  }

  async updateReply(change: ReviewReplyChange): Promise<ReviewReplyRecord | null> {
    const { count } = await prisma.reviewReply.updateMany({
      where: {
        reviewId: change.reviewId,
        tenantId: change.tenantId,
        authorUserId: change.updatedById,
        moderationStatus: { not: 'REMOVED' },
      },
      data: {
        body: change.body,
        contentFlags: change.contentFlags,
        moderationStatus: change.moderationStatus,
        updatedById: change.updatedById,
      },
    })
    if (count === 0) return null

    const row = await prisma.reviewReply.findFirstOrThrow({
      where: { reviewId: change.reviewId, tenantId: change.tenantId },
      select: reviewReplySelect,
    })
    return { ...row, moderationStatus: replyStatusOf(row.moderationStatus) }
  }

  async createDispute(dispute: NewReviewDispute): Promise<ReviewDisputeRecord> {
    try {
      return await prisma.$transaction(async (tx) => {
        const { count } = await tx.review.updateMany({
          where: {
            id: dispute.reviewId,
            tenantId: dispute.tenantId,
            ...ratedReviewWhere,
            subjectType: { in: [...PUBLIC_COMMENT_SUBJECT_TYPES] },
          },
          data: { updatedAt: new Date() },
        })
        if (count === 0) throw new ReviewNotFoundError()
        return tx.reviewDispute.create({ data: dispute, select: reviewDisputeSelect })
      })
    } catch (error) {
      if (uniqueViolation(error) !== null) throw new ReviewDisputeExistsError()
      throw error
    }
  }

  async listPublicComments(query: PublicReviewCommentsQuery): Promise<PublicReviewCommentsPage> {
    const { subject } = query
    const where: Prisma.ReviewWhereInput = {
      ...publicCommentWhere,
      tenantId: subject.tenantId,
      subjectType: subject.type,
      ...(subject.type === 'BROKER' ? { subjectBrokerId: subject.id } : {}),
    }
    const [total, rows] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        select: publicCommentSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ])

    return { items: rows.map(toPublicCommentRecord), total }
  }

  async findReportTarget(reviewId: string): Promise<ReviewReportTarget | null> {
    const row = await prisma.review.findFirst({
      where: { id: reviewId, ...publicCommentWhere },
      select: { id: true, tenantId: true, subjectType: true, subjectBrokerId: true },
    })
    if (!row) return null
    const subjectType = publicSubjectTypeOf(row.subjectType)
    return {
      reviewId: row.id,
      tenantId: row.tenantId,
      subject: {
        type: subjectType,
        id: subjectType === 'BROKER' ? (row.subjectBrokerId ?? '') : row.tenantId,
        tenantId: row.tenantId,
      },
    }
  }

  async hasReport(reviewId: string, reporterKey: string): Promise<boolean> {
    const row = await prisma.reviewReport.findUnique({
      where: { reviewId_reporterKey: { reviewId, reporterKey } },
      select: { id: true },
    })
    return row !== null
  }

  async createReport(report: NewReviewReport): Promise<void> {
    try {
      await prisma.reviewReport.create({ data: report, select: { id: true } })
    } catch (error) {
      if (uniqueViolation(error) === null) throw error
    }
  }
}
