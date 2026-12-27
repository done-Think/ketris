import type { Prisma } from '@prisma/client'

import {
  PUBLIC_COMMENT_SUBJECT_TYPES,
  RATED_MODERATION_STATUSES,
} from '../domain/review-visibility'

export const ratedReviewWhere = {
  status: 'PUBLISHED',
  deletedAt: null,
  moderationStatus: { in: [...RATED_MODERATION_STATUSES] },
} satisfies Prisma.ReviewWhereInput

export const commentShownToSubjectWhere = {
  ...ratedReviewWhere,
  moderationStatus: 'APPROVED',
} satisfies Prisma.ReviewWhereInput

export const publicCommentWhere = {
  ...commentShownToSubjectWhere,
  commentVisibility: 'PUBLIC',
  comment: { not: null },
  subjectType: { in: [...PUBLIC_COMMENT_SUBJECT_TYPES] },
} satisfies Prisma.ReviewWhereInput

export const editableByAuthorWhere = {
  deletedAt: null,
  moderatedAt: null,
  NOT: { dispute: { is: { decidedAt: null } } },
} satisfies Prisma.ReviewWhereInput
