import { Prisma } from '@prisma/client'
import type { ContractListFilters, ContractReadScope } from '../types/contract-entity'
import { contractReadWhere } from './contract-query'
import { contractPeriodDates } from './contract-period'

export function contractListQuery(filters: ContractListFilters, scope: ContractReadScope) {
  const conditions: Prisma.Sql[] = [contractReadSql(scope)]
  const where: Prisma.ContractWhereInput = {
    AND: [contractReadWhere(scope)],
    status: filters.status,
    type: filters.type,
    propertyId: filters.propertyId,
  }
  if (filters.status) conditions.push(Prisma.sql`c.status::text = ${filters.status}`)
  if (filters.type) conditions.push(Prisma.sql`c.type::text = ${filters.type}`)
  if (filters.propertyId) conditions.push(Prisma.sql`c."propertyId" = ${filters.propertyId}`)
  const search = filters.search?.trim()
  if (search) {
    where.OR = [
      { code: { contains: search, mode: 'insensitive' } },
      { property: { title: { contains: search, mode: 'insensitive' } } },
      { parties: { some: { name: { contains: search, mode: 'insensitive' } } } },
    ]
    const term = '%' + search + '%'
    conditions.push(
      Prisma.sql`c.id IN (
        SELECT matched.id FROM contracts matched WHERE matched.code ILIKE ${term}
        UNION
        SELECT matched.id FROM contracts matched
        JOIN properties property ON property.id = matched."propertyId" WHERE property.title ILIKE ${term}
        UNION
        SELECT party."contractId" FROM contract_parties party WHERE party.name ILIKE ${term}
      )`,
    )
  }
  const dates = contractPeriodDates()
  const end =
    filters.period === 'THIS_MONTH'
      ? dates.nextMonth
      : filters.period === 'NEXT_90_DAYS'
        ? dates.after90
        : null
  if (end) {
    where.endDate = { gte: dates.today, lt: end }
    conditions.push(Prisma.sql`c."endDate" >= ${dates.today} AND c."endDate" < ${end}`)
  }
  return { where, sql: Prisma.join(conditions, ' AND ') }
}

function contractReadSql(scope: ContractReadScope): Prisma.Sql {
  if (scope.kind === 'party')
    return Prisma.sql`EXISTS (
    SELECT 1 FROM contract_parties p JOIN users u ON u.id = p."userId"
    WHERE p."contractId" = c.id AND p.role = 'RENTER' AND p."userId" = ${scope.userId}
      AND u.active = true AND u.role = 'RENTER'
  )`
  if (scope.kind === 'propertyOwner')
    return Prisma.sql`(c."tenantId" = ${scope.tenantId} AND i."ownerId" = ${scope.ownerId})`
  const own = scope.responsibleId
    ? Prisma.sql`(c."tenantId" = ${scope.tenantId} AND (i."responsibleId" = ${scope.responsibleId}
        OR EXISTS (SELECT 1 FROM opportunities o WHERE o.id = c."sourceOpportunityId" AND o."responsibleId" = ${scope.responsibleId})))`
    : Prisma.sql`c."tenantId" = ${scope.tenantId}`
  return scope.landlordUserId
    ? Prisma.sql`(${own} OR EXISTS (SELECT 1 FROM contract_parties p JOIN users u ON u.id = p."userId"
        WHERE p."contractId" = c.id AND p.role = 'LANDLORD' AND p."userId" = ${scope.landlordUserId} AND u.active = true))`
    : own
}
