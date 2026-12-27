import type { Prisma } from '@prisma/client'

export type ReviewInvitationRow = Prisma.ReviewInvitationGetPayload<{
  include: {
    broker: { select: { name: true } }
    tenant: { select: { name: true } }
    reviews: {
      include: {
        scores: { select: { criterion: true; score: true } }
        dispute: { select: { decidedAt: true } }
      }
    }
  }
}>
