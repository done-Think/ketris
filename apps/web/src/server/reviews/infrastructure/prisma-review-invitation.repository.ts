import type { Prisma } from '@prisma/client'

import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'

import type { ReviewInvitationRepository } from '../application/ports/review-invitation-repository.port'
import { ReviewAlreadyExistsError, ReviewLockedByModerationError } from '../domain/errors'
import { changedReviewFields } from '../domain/review-changes'
import type { ReviewRecord } from '../types/review-application'
import type {
  InvitationReviewsChange,
  InvitationReviewsCreation,
  NewReviewInvitation,
  RecentContactInvitationQuery,
  ReviewInvitationAccount,
  ReviewInvitationChange,
  ReviewInvitationRecord,
} from '../types/review-invitation'
import type { ReviewInvitationRow } from '../types/review-invitation-persistence'
import { reviewInclude, sourceColumns, subjectColumns, toReviewRecord } from './review-mapper'
import { editableByAuthorWhere } from './review-visibility-filters'

const invitationInclude = {
  broker: { select: { name: true } },
  tenant: { select: { name: true } },
  reviews: { where: { deletedAt: null }, include: reviewInclude, orderBy: { createdAt: 'asc' } },
} as const

function toInvitationRecord(row: ReviewInvitationRow): ReviewInvitationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    visitId: row.visitId,
    brokerId: row.brokerId,
    brokerName: row.broker.name,
    agencyName: row.tenant.name,
    recipientUserId: row.recipientUserId,
    recipientName: row.recipientName,
    email: row.email,
    phone: row.phone,
    propertyLabel: row.propertyLabel,
    visitAt: row.visitAt,
    expiresAt: row.expiresAt,
    canceledAt: row.canceledAt,
    createdAt: row.createdAt,
    reviews: row.reviews.map(toReviewRecord),
  }
}

async function setInvitationReviewsStatus(
  tx: Prisma.TransactionClient,
  change: ReviewInvitationChange & { invitationId: string },
  from: 'PUBLISHED' | 'HIDDEN',
  to: 'PUBLISHED' | 'HIDDEN',
): Promise<void> {
  const reviews = await tx.review.findMany({
    where: {
      tenantId: change.tenantId,
      invitationId: change.invitationId,
      status: from,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (reviews.length === 0) return

  const ids = reviews.map(({ id }) => id)
  await tx.review.updateMany({
    where: { tenantId: change.tenantId, id: { in: ids } },
    data: { status: to, updatedById: change.actorUserId },
  })
  await tx.reviewAuditEvent.createMany({
    data: ids.map((reviewId) => ({
      tenantId: change.tenantId,
      reviewId,
      actorUserId: change.actorUserId,
      action: to === 'HIDDEN' ? ('HIDDEN' as const) : ('RESTORED' as const),
      changedFields: ['status'],
    })),
  })
}

export class PrismaReviewInvitationRepository implements ReviewInvitationRepository {
  async findByVisit(tenantId: string, visitId: string): Promise<ReviewInvitationRecord | null> {
    const row = await prisma.reviewInvitation.findFirst({
      where: { tenantId, visitId },
      include: invitationInclude,
    })
    return row ? toInvitationRecord(row) : null
  }

  async findByTokenHash(tokenHash: string): Promise<ReviewInvitationRecord | null> {
    const row = await prisma.reviewInvitation.findUnique({
      where: { tokenHash },
      include: invitationInclude,
    })
    return row ? toInvitationRecord(row) : null
  }

  async findAccountByEmail(
    tenantId: string,
    email: string,
  ): Promise<ReviewInvitationAccount | null> {
    return prisma.user.findFirst({
      where: { tenantId, active: true, email: { equals: email, mode: 'insensitive' } },
      select: { id: true, role: true },
      orderBy: { createdAt: 'asc' },
    })
  }

  async hasRecentForContact(query: RecentContactInvitationQuery): Promise<boolean> {
    const recent = await prisma.reviewInvitation.findFirst({
      where: {
        tenantId: query.tenantId,
        brokerId: query.brokerId,
        contactKey: query.contactKey,
        canceledAt: null,
        createdAt: { gte: query.since },
      },
      select: { id: true },
    })
    return recent !== null
  }

  async create(invitation: NewReviewInvitation): Promise<ReviewInvitationRecord> {
    try {
      const row = await prisma.reviewInvitation.create({
        data: invitation,
        include: invitationInclude,
      })
      return toInvitationRecord(row)
    } catch (error) {
      if (uniqueViolation(error) === null) throw error
      const existing = await this.findByVisit(invitation.tenantId, invitation.visitId)
      if (!existing) throw error
      return existing
    }
  }

  async cancel(change: ReviewInvitationChange): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const invitation = await tx.reviewInvitation.findFirst({
        where: { tenantId: change.tenantId, visitId: change.visitId, canceledAt: null },
        select: { id: true },
      })
      if (!invitation) return false

      await tx.reviewInvitation.updateMany({
        where: { id: invitation.id, tenantId: change.tenantId, canceledAt: null },
        data: { canceledAt: new Date(), canceledById: change.actorUserId },
      })
      await setInvitationReviewsStatus(
        tx,
        { ...change, invitationId: invitation.id },
        'PUBLISHED',
        'HIDDEN',
      )
      return true
    })
  }

  async restore(change: ReviewInvitationChange): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const invitation = await tx.reviewInvitation.findFirst({
        where: { tenantId: change.tenantId, visitId: change.visitId, canceledAt: { not: null } },
        select: { id: true },
      })
      if (!invitation) return false

      await tx.reviewInvitation.updateMany({
        where: { id: invitation.id, tenantId: change.tenantId },
        data: { canceledAt: null, canceledById: null },
      })
      await setInvitationReviewsStatus(
        tx,
        { ...change, invitationId: invitation.id },
        'HIDDEN',
        'PUBLISHED',
      )
      return true
    })
  }

  async createReviews(creation: InvitationReviewsCreation): Promise<ReviewRecord[]> {
    const { invitation } = creation
    try {
      return await prisma.$transaction(async (tx) => {
        const created: ReviewRecord[] = []
        for (const review of creation.reviews) {
          const subject = { type: review.subjectType, id: review.subjectId }
          const row = await tx.review.create({
            data: {
              tenantId: invitation.tenantId,
              invitationId: invitation.id,
              authorUserId: invitation.recipientUserId,
              authorRole: 'RENTER',
              ...subjectColumns(subject, invitation.tenantId),
              ...sourceColumns({ type: 'VISIT', id: invitation.visitId }),
              reviewerType: 'VISITOR',
              comment: creation.comment,
              ...creation.moderation,
              scores: { create: review.scores },
              auditEvents: {
                create: { actorUserId: invitation.recipientUserId, action: 'CREATED' },
              },
            },
            include: reviewInclude,
          })
          created.push(toReviewRecord(row))
        }
        return created
      })
    } catch (error) {
      if (uniqueViolation(error) !== null) throw new ReviewAlreadyExistsError()
      throw error
    }
  }

  async updateReviews(change: InvitationReviewsChange): Promise<ReviewRecord[]> {
    const { invitation } = change
    const actorUserId = invitation.recipientUserId

    return prisma.$transaction(async (tx) => {
      for (const review of change.reviews) {
        const before = invitation.reviews.find(({ id }) => id === review.id)
        if (!before) continue
        const changedFields = changedReviewFields(before, {
          scores: review.scores,
          comment: change.comment,
        })
        if (changedFields.length === 0) continue

        const { count } = await tx.review.updateMany({
          where: {
            id: review.id,
            tenantId: invitation.tenantId,
            invitationId: invitation.id,
            ...editableByAuthorWhere,
          },
          data: { comment: change.comment, ...review.moderation, updatedById: actorUserId },
        })
        if (count === 0) throw new ReviewLockedByModerationError()
        for (const { criterion, score } of review.scores)
          await tx.reviewScore.updateMany({
            where: { reviewId: review.id, tenantId: invitation.tenantId, criterion },
            data: { score },
          })
        await tx.reviewAuditEvent.create({
          data: {
            tenantId: invitation.tenantId,
            reviewId: review.id,
            actorUserId,
            action: 'UPDATED',
            changedFields,
          },
        })
      }

      const rows = await tx.review.findMany({
        where: { tenantId: invitation.tenantId, invitationId: invitation.id, deletedAt: null },
        include: reviewInclude,
        orderBy: { createdAt: 'asc' },
      })
      return rows.map(toReviewRecord)
    })
  }
}
