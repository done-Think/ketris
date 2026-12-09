import type { Prisma } from '@prisma/client'
import { activePropertyBrokerWhere } from './property-broker-eligibility'
import { readPropertyAccessHistory, recordPropertyAccessHistory } from './property-access-history'

export interface SharePropertyBrokerAccessCommand {
  tenantId: string
  sourceId: string
  destinationId: string
  actorId: string
  revoke?: boolean
}

// Grants or revokes the destination's access to every property the source can currently reach,
// keeping the access history in step. Returns the properties whose access actually changed.
export async function sharePropertyBrokerAccess(
  tx: Prisma.TransactionClient,
  { tenantId, sourceId, destinationId, actorId, revoke }: SharePropertyBrokerAccessCommand,
): Promise<string[]> {
  const propertyScope: Prisma.PropertyWhereInput = {
    tenantId,
    OR: [
      { responsibleId: sourceId },
      {
        brokerAccess: {
          some: { tenantId, userId: sourceId, user: activePropertyBrokerWhere() },
        },
      },
    ],
  }
  const properties = await tx.property.findMany({ where: propertyScope, select: { id: true } })
  const before = await readPropertyAccessHistory(
    tx,
    tenantId,
    properties.map((row) => row.id),
  )
  const authorized = await tx.property.findMany({
    where: { AND: [propertyScope, { id: { in: before.map((row) => row.id) } }] },
    select: { id: true, responsibleId: true },
  })
  const existing = await tx.propertyBrokerAccess.findMany({
    where: { tenantId, userId: destinationId },
    select: { propertyId: true },
  })
  const existingIds = new Set(existing.map((row) => row.propertyId))
  const targets = authorized.filter(
    (row) =>
      row.responsibleId !== destinationId &&
      (revoke ? existingIds.has(row.id) : !existingIds.has(row.id)),
  )
  if (revoke) {
    await tx.propertyBrokerAccess.deleteMany({
      where: { tenantId, userId: destinationId, propertyId: { in: targets.map((row) => row.id) } },
    })
  } else if (targets.length) {
    await tx.propertyBrokerAccess.createMany({
      data: targets.map((row) => ({ tenantId, propertyId: row.id, userId: destinationId })),
      skipDuplicates: true,
    })
  }
  await recordPropertyAccessHistory(tx, tenantId, before, actorId)
  return targets.map((row) => row.id)
}
