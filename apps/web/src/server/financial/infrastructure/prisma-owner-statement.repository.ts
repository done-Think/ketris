import type { Prisma } from '@prisma/client'

import { prisma } from '@server/db/prisma'
import { calendarMonthDateRange } from '@shared/contracts/time/time-zone-calendar'
import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { OwnerStatementRepository } from '../application/ports/owner-statement-repository.port'
import { openChargeStatuses } from '../domain/charge-status'
import type { OwnerStatementScope, OwnerStatementSource } from '../types/owner-statement'
import { buildPropertyAddress, chargeInclude, toStoredCharge } from './prisma-charge.repository'

function ownedContractWhere(scope: OwnerStatementScope): Prisma.ContractWhereInput {
  const linkedAsLandlord: Prisma.ContractWhereInput = {
    parties: { some: { role: 'LANDLORD', userId: scope.userId, user: { active: true } } },
  }
  if (!scope.ownedPropertiesTenantId) return linkedAsLandlord

  return {
    OR: [
      linkedAsLandlord,
      { tenantId: scope.ownedPropertiesTenantId, property: { ownerId: scope.userId } },
    ],
  }
}

function monthMovementWhere(month: CalendarMonth): Prisma.ChargeWhereInput {
  const range = calendarMonthDateRange(month)
  return {
    type: 'RECEIVABLE',
    OR: [
      { status: 'PAID', paidAt: { gte: range.start, lt: range.end } },
      {
        status: { in: [...openChargeStatuses] },
        dueDate: { gte: range.start, lt: range.end },
      },
    ],
  }
}

export class PrismaOwnerStatementRepository implements OwnerStatementRepository {
  async findStatementSource(
    scope: OwnerStatementScope,
    month: CalendarMonth,
  ): Promise<OwnerStatementSource> {
    const contractWhere = ownedContractWhere(scope)
    const movement = monthMovementWhere(month)

    const [contracts, charges] = await Promise.all([
      prisma.contract.findMany({
        where: {
          AND: [contractWhere, { OR: [{ status: 'ACTIVE' }, { charges: { some: movement } }] }],
        },
        orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          code: true,
          tenant: { select: { name: true } },
          property: {
            select: {
              id: true,
              title: true,
              address: { select: { street: true, neighborhood: true, city: true } },
            },
          },
        },
      }),
      prisma.charge.findMany({
        where: { AND: [movement, { contract: contractWhere }] },
        orderBy: [{ dueDate: 'asc' }, { code: 'asc' }],
        include: chargeInclude,
      }),
    ])

    return {
      contracts: contracts.map((contract) => ({
        id: contract.id,
        code: contract.code,
        agencyName: contract.tenant.name,
        propertyId: contract.property.id,
        propertyTitle: contract.property.title,
        propertyAddress: buildPropertyAddress(contract.property.address),
      })),
      charges: charges.map(toStoredCharge),
    }
  }
}
