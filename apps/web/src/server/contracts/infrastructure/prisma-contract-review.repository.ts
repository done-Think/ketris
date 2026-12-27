import { prisma } from '@server/db/prisma'

import type { ContractReviewRepository } from '../application/ports/contract-review-repository.port'
import type { UserRole } from '@server/auth/domain/user.entity'

import type {
  ContractReviewCandidate,
  ContractReviewerAccount,
  ContractReviewNoticeDue,
  ReviewableContractsQuery,
} from '../types/contract-review'

const reviewerParty = { role: { in: ['RENTER' as const, 'LANDLORD' as const] } }
const activeUser = { is: { active: true } }
const propertyOwnerAccount = { is: { active: true, role: 'PROPERTY_OWNER' as const } }

function reviewableStatus(closedSince: Date) {
  return {
    OR: [
      { status: 'ACTIVE' as const },
      { status: 'CLOSED' as const, closedAt: { gte: closedSince } },
    ],
  }
}

function propertyOwnerReviewer(
  owner: { id: string; role: UserRole; tenantId: string; active: boolean } | null,
): ContractReviewerAccount[] {
  if (!owner?.active || owner.role !== 'PROPERTY_OWNER') return []
  return [
    { userId: owner.id, partyRole: 'LANDLORD', userRole: owner.role, userTenantId: owner.tenantId },
  ]
}

export class PrismaContractReviewRepository implements ContractReviewRepository {
  async listReviewableContractIds(query: ReviewableContractsQuery): Promise<string[]> {
    const rows = await prisma.contract.findMany({
      where: {
        ...reviewableStatus(query.closedSince),
        ...(query.tenantId === null ? {} : { tenantId: query.tenantId }),
        AND: [
          {
            OR: [
              { parties: { some: { ...reviewerParty, userId: query.userId } } },
              { property: { ownerId: query.userId, owner: propertyOwnerAccount } },
            ],
          },
        ],
      },
      select: { id: true },
      orderBy: [{ startDate: 'desc' }, { id: 'asc' }],
    })
    return rows.map(({ id }) => id)
  }

  async listNoticeCandidates(closedSince: Date): Promise<ContractReviewCandidate[]> {
    const rows = await prisma.contract.findMany({
      where: {
        ...reviewableStatus(closedSince),
        AND: [
          {
            OR: [
              { parties: { some: { ...reviewerParty, user: activeUser } } },
              { property: { owner: propertyOwnerAccount } },
            ],
          },
        ],
      },
      select: {
        id: true,
        tenantId: true,
        status: true,
        startDate: true,
        closedAt: true,
        parties: {
          where: { ...reviewerParty, user: activeUser },
          select: { role: true, user: { select: { id: true, role: true, tenantId: true } } },
        },
        property: {
          select: {
            owner: { select: { id: true, role: true, tenantId: true, active: true } },
          },
        },
      },
    })

    return rows.map((row) => ({
      contractId: row.id,
      tenantId: row.tenantId,
      status: row.status,
      startDate: row.startDate,
      closedAt: row.closedAt,
      reviewers: [
        ...row.parties.flatMap(({ role, user }) =>
          user
            ? [
                {
                  userId: user.id,
                  partyRole: role,
                  userRole: user.role,
                  userTenantId: user.tenantId,
                },
              ]
            : [],
        ),
        ...propertyOwnerReviewer(row.property.owner),
      ],
    }))
  }

  async claimNotice(notice: ContractReviewNoticeDue): Promise<boolean> {
    const created = await prisma.contractReviewNotice.createMany({
      data: [
        {
          tenantId: notice.tenantId,
          contractId: notice.contractId,
          userId: notice.userId,
          period: notice.period,
        },
      ],
      skipDuplicates: true,
    })
    return created.count > 0
  }
}
