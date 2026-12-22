import type { Prisma } from '@prisma/client'

export type ReviewRow = Prisma.ReviewGetPayload<{
  include: { scores: { select: { criterion: true; score: true } } }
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
