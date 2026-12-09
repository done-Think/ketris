import type { Prisma } from '@prisma/client'
import { propertyBrokerAccessWhere } from '@server/properties/public/property-access'

// Without brokerId the scope covers the whole tenant (managers). With brokerId it keeps the
// properties the broker is responsible for or was given access to.
export function crmPropertyAccessWhere(
  tenantId: string,
  brokerId?: string,
): Prisma.PropertyWhereInput {
  return brokerId === undefined
    ? { tenantId }
    : propertyBrokerAccessWhere(tenantId, brokerId, { includeSharedBrokers: true })
}
