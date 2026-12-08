import { Prisma } from '@prisma/client'
import { prisma } from '@server/db/prisma'
import { calendarMonthDateRange } from '@shared/contracts/time/time-zone-calendar'
import type { ChargeListFilters, ChargeStatusCounts } from '../types/charge-entity'
import type { ChargeReadScope } from '../types/charge-read-scope'
import type { ChargeStatus } from '../types/charge'

function readScope(scope: ChargeReadScope): Prisma.Sql {
  if (scope.kind === 'propertyOwner')
    return Prisma.sql`(c."tenantId" = ${scope.tenantId} AND EXISTS (
    SELECT 1 FROM contracts contract JOIN properties property ON property.id = contract."propertyId"
    WHERE contract.id = c."contractId" AND property."ownerId" = ${scope.ownerId}
  ))`
  const party = (
    userId: string,
    role: 'RENTER' | 'LANDLORD',
  ) => Prisma.sql`(c.type = 'RECEIVABLE' AND EXISTS (
    SELECT 1 FROM contract_parties party JOIN users account ON account.id = party."userId"
    WHERE party."contractId" = c."contractId" AND party.role::text = ${role}
      AND party."userId" = ${userId} AND account.active = true
      ${role === 'RENTER' ? Prisma.sql`AND account.role = 'RENTER'` : Prisma.empty}
  ))`
  if (scope.kind === 'renter') return party(scope.userId, 'RENTER')
  return scope.landlordUserId
    ? Prisma.sql`(c."tenantId" = ${scope.tenantId} OR ${party(scope.landlordUserId, 'LANDLORD')})`
    : Prisma.sql`c."tenantId" = ${scope.tenantId}`
}

function statusCondition(status: ChargeStatus | undefined, today: Date): Prisma.Sql {
  if (!status) return Prisma.sql`TRUE`
  if (status === 'OVERDUE')
    return Prisma.sql`(c.status IN ('PENDING', 'SCHEDULED') AND c."dueDate" < ${today})`
  if (status === 'PENDING' || status === 'SCHEDULED')
    return Prisma.sql`(c.status = ${status}::"ChargeStatus" AND c."dueDate" >= ${today})`
  return Prisma.sql`c.status = ${status}::"ChargeStatus"`
}

export async function readChargeSearchPage(
  filters: ChargeListFilters,
  page: number,
  pageSize: number,
) {
  const term = `%${filters.search?.trim()}%`
  const conditions = [
    readScope(filters.scope),
    Prisma.sql`c.id IN (
    SELECT charge.id FROM charges charge WHERE charge.code ILIKE ${term} OR charge.description ILIKE ${term}
    UNION
    SELECT charge.id FROM charges charge JOIN contracts contract ON contract.id = charge."contractId"
    JOIN properties property ON property.id = contract."propertyId" WHERE property.title ILIKE ${term}
    UNION
    SELECT charge.id FROM charges charge JOIN contract_parties party ON party."contractId" = charge."contractId"
    WHERE party.role = 'RENTER' AND party.name ILIKE ${term}
  )`,
  ]
  if (filters.type) conditions.push(Prisma.sql`c.type = ${filters.type}::"ChargeType"`)
  if (filters.contractId) conditions.push(Prisma.sql`c."contractId" = ${filters.contractId}`)
  if (filters.dueMonth) {
    const range = calendarMonthDateRange(filters.dueMonth)
    conditions.push(Prisma.sql`c."dueDate" >= ${range.start} AND c."dueDate" < ${range.end}`)
  }
  const where = Prisma.join(conditions, ' AND ')
  const statuses = ['PENDING', 'OVERDUE', 'PAID', 'SCHEDULED', 'CANCELED'] as const
  const [counts, ids] = await Promise.all([
    prisma.$queryRaw<(ChargeStatusCounts & { totalCount: number })[]>(Prisma.sql`
      SELECT count(*)::integer AS "ALL",
        ${Prisma.join(statuses.map((status) => Prisma.sql`(count(*) FILTER (WHERE ${statusCondition(status, filters.today)}))::integer AS ${Prisma.raw('"' + status + '"')}`))},
        (count(*) FILTER (WHERE ${statusCondition(filters.status, filters.today)}))::integer AS "totalCount"
      FROM charges c WHERE ${where}
    `),
    prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT c.id FROM charges c WHERE ${where} AND ${statusCondition(filters.status, filters.today)}
      ORDER BY c."updatedAt" DESC, c.id ASC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    `),
  ])
  return { ids: ids.map(({ id }) => id), ...counts[0] }
}
