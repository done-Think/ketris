import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'

import type { ReviewRepository } from '../application/ports/review-repository.port'
import { ReviewAlreadyExistsError, ReviewLockedByModerationError } from '../domain/errors'
import { reviewHeadlineScores } from '../domain/review-headline'
import { isLockedByModeration } from '../domain/review-visibility'
import type {
  AuthoredReviewQuery,
  AuthoredSourceReview,
  AuthoredSourceReviewQuery,
  NewReview,
  PublicSubjectReview,
  PublicSubjectReviewsQuery,
  PublicSubjectsQuery,
  ReviewChanges,
  ReviewComment,
  ReviewCommentsQuery,
  ReviewRecord,
  SubjectReviews,
  SubjectScores,
  SubjectScoresQuery,
} from '../types/review-application'
import {
  commentShownToSubjectWhere,
  editableByAuthorWhere,
  ratedReviewWhere,
} from './review-visibility-filters'
import {
  reviewInclude,
  sourceColumns,
  sourceIdOf,
  subjectColumns,
  subjectFilter,
  subjectIdOf,
  toReviewRecord,
} from './review-mapper'

export class PrismaReviewRepository implements ReviewRepository {
  async create(review: NewReview): Promise<ReviewRecord> {
    try {
      const row = await prisma.review.create({
        data: {
          tenantId: review.tenantId,
          authorUserId: review.authorUserId,
          authorRole: review.authorRole,
          ...subjectColumns(review.subject, review.tenantId),
          ...sourceColumns(review.source),
          reviewerType: review.reviewerType,
          contractPeriod: review.contractPeriod,
          comment: review.comment,
          ...review.moderation,
          scores: { create: review.scores },
          auditEvents: { create: { actorUserId: review.authorUserId, action: 'CREATED' } },
        },
        include: reviewInclude,
      })
      return toReviewRecord(row)
    } catch (error) {
      if (uniqueViolation(error) !== null) throw new ReviewAlreadyExistsError()
      throw error
    }
  }

  async findAuthored(query: AuthoredReviewQuery): Promise<ReviewRecord | null> {
    const row = await prisma.review.findFirst({
      where: {
        id: query.reviewId,
        authorUserId: query.authorUserId,
        deletedAt: null,
        ...(query.tenantId === null ? {} : { tenantId: query.tenantId }),
      },
      include: reviewInclude,
    })
    return row ? toReviewRecord(row) : null
  }

  async findAuthoredBySource(
    query: AuthoredSourceReviewQuery,
  ): Promise<AuthoredSourceReview | null> {
    const row = await prisma.review.findFirst({
      where: {
        ...sourceColumns(query.source),
        contractPeriod: query.contractPeriod,
        subjectType: query.subjectType,
        authorUserId: query.authorUserId,
        ...(query.tenantId === null ? {} : { tenantId: query.tenantId }),
      },
      include: reviewInclude,
    })
    return row ? { record: toReviewRecord(row), removed: row.deletedAt !== null } : null
  }

  async update(changes: ReviewChanges): Promise<ReviewRecord | null> {
    const { id, tenantId, authorUserId } = changes

    return prisma.$transaction(async (tx) => {
      const { count } = await tx.review.updateMany({
        where: { id, tenantId, authorUserId, ...editableByAuthorWhere },
        data: { comment: changes.comment, ...changes.moderation, updatedById: authorUserId },
      })
      if (count === 0) {
        const current = await tx.review.findFirst({
          where: { id, tenantId, authorUserId, deletedAt: null },
          include: reviewInclude,
        })
        if (current && isLockedByModeration(toReviewRecord(current)))
          throw new ReviewLockedByModerationError()
        return null
      }

      if (changes.changedFields.includes('scores')) {
        await tx.reviewScore.deleteMany({
          where: {
            reviewId: id,
            tenantId,
            criterion: { notIn: changes.scores.map(({ criterion }) => criterion) },
          },
        })
        for (const { criterion, score } of changes.scores)
          await tx.reviewScore.upsert({
            where: { reviewId_criterion: { reviewId: id, criterion } },
            create: { tenantId, reviewId: id, criterion, score },
            update: { score },
          })
      }
      await tx.reviewAuditEvent.create({
        data: {
          tenantId,
          reviewId: id,
          actorUserId: authorUserId,
          action: 'UPDATED',
          changedFields: changes.changedFields,
        },
      })

      return toReviewRecord(
        await tx.review.findFirstOrThrow({ where: { id, tenantId }, include: reviewInclude }),
      )
    })
  }

  async listPublishedScores(query: SubjectScoresQuery): Promise<SubjectScores[]> {
    if (query.subjectType === 'AGENCY' && !query.subjectIds.includes(query.tenantId)) return []

    const rows = await prisma.review.findMany({
      where: {
        tenantId: query.tenantId,
        ...ratedReviewWhere,
        ...subjectFilter(query.subjectType, query.subjectIds),
      },
      select: {
        tenantId: true,
        subjectType: true,
        subjectBrokerId: true,
        subjectProviderId: true,
        scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
      },
    })
    const bySubject = new Map<string, number[][]>()
    for (const row of rows) {
      const subjectId = subjectIdOf(row)
      const reviewScores = bySubject.get(subjectId) ?? []
      reviewScores.push(reviewHeadlineScores(row.scores))
      bySubject.set(subjectId, reviewScores)
    }

    return [...bySubject].map(([subjectId, reviewScores]) => ({ subjectId, reviewScores }))
  }

  async listPublicSubjectScores(query: PublicSubjectsQuery): Promise<SubjectScores[]> {
    if (query.subjects.length === 0) return []

    const rows = await prisma.review.findMany({
      where: {
        ...ratedReviewWhere,
        subjectType: query.subjectType,
        OR: query.subjects.map((subject) =>
          query.subjectType === 'AGENCY'
            ? { tenantId: subject.tenantId }
            : { tenantId: subject.tenantId, subjectBrokerId: subject.id },
        ),
      },
      select: {
        tenantId: true,
        subjectType: true,
        subjectBrokerId: true,
        subjectProviderId: true,
        scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
      },
    })
    const bySubject = new Map<string, number[][]>()
    for (const row of rows) {
      const subjectId = subjectIdOf(row)
      const reviewScores = bySubject.get(subjectId) ?? []
      reviewScores.push(reviewHeadlineScores(row.scores))
      bySubject.set(subjectId, reviewScores)
    }

    return [...bySubject].map(([subjectId, reviewScores]) => ({ subjectId, reviewScores }))
  }

  async listPublishedReviews(query: SubjectScoresQuery): Promise<SubjectReviews[]> {
    if (query.subjectType === 'AGENCY' && !query.subjectIds.includes(query.tenantId)) return []

    const rows = await prisma.review.findMany({
      where: {
        tenantId: query.tenantId,
        ...ratedReviewWhere,
        ...subjectFilter(query.subjectType, query.subjectIds),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        tenantId: true,
        subjectType: true,
        subjectBrokerId: true,
        subjectProviderId: true,
        sourceType: true,
        sourceVisitId: true,
        sourceContractId: true,
        sourceMaintenanceTicketId: true,
        createdAt: true,
        scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
      },
    })
    const bySubject = new Map<string, SubjectReviews['reviews']>()
    for (const row of rows) {
      const subjectId = subjectIdOf(row)
      const reviews = bySubject.get(subjectId) ?? []
      reviews.push({
        id: row.id,
        sourceId: sourceIdOf(row),
        scores: row.scores,
        createdAt: row.createdAt,
      })
      bySubject.set(subjectId, reviews)
    }

    return [...bySubject].map(([subjectId, reviews]) => ({ subjectId, reviews }))
  }

  async listRecentComments(query: ReviewCommentsQuery): Promise<ReviewComment[]> {
    if (query.subject.type === 'AGENCY' && query.subject.id !== query.tenantId) return []

    const rows = await prisma.review.findMany({
      where: {
        tenantId: query.tenantId,
        ...commentShownToSubjectWhere,
        ...subjectFilter(query.subject.type, [query.subject.id]),
        comment: { not: null },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit,
      select: {
        id: true,
        comment: true,
        authorRole: true,
        createdAt: true,
        scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
      },
    })

    return rows.flatMap(({ comment, scores, ...row }) =>
      comment ? [{ ...row, comment, scores: reviewHeadlineScores(scores) }] : [],
    )
  }

  async listPublicSubjectReviews(query: PublicSubjectReviewsQuery): Promise<PublicSubjectReview[]> {
    const { subject } = query

    return prisma.review.findMany({
      where: {
        ...ratedReviewWhere,
        subjectType: query.subjectType,
        tenantId: subject.tenantId,
        ...(query.subjectType === 'BROKER' ? { subjectBrokerId: subject.id } : {}),
      },
      select: {
        reviewerType: true,
        sourceType: true,
        scores: { select: { criterion: true, score: true }, orderBy: { criterion: 'asc' } },
      },
    })
  }
}
