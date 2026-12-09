import type { Prisma } from '@prisma/client'
import { activePropertyBrokerWhere } from './property-broker-eligibility'

export interface PropertyAccessPolicyOptions {
  // Brokers a property was shared with (property_broker_access) only count when this is true. Each
  // caller states it on purpose: a surface that leaves it false is reserved to the responsible broker.
  includeSharedBrokers: boolean
}

export interface PropertyAccessActor {
  id: string
  role: string
}

export interface PropertyAccessSubject {
  responsibleId: string | null
  ownerId?: string | null
  brokerIds?: readonly string[]
}

// The single answer to "which properties may this broker reach?", as a Prisma filter.
export function propertyBrokerAccessWhere(
  tenantId: string,
  brokerId: string,
  { includeSharedBrokers }: PropertyAccessPolicyOptions,
): Prisma.PropertyWhereInput {
  if (!includeSharedBrokers) return { tenantId, responsibleId: brokerId }
  return {
    tenantId,
    OR: [
      { responsibleId: brokerId },
      {
        brokerAccess: {
          some: { tenantId, userId: brokerId, user: activePropertyBrokerWhere(tenantId) },
        },
      },
    ],
  }
}

// The same rule for a property already loaded in memory.
export function canAccessProperty(
  actor: PropertyAccessActor,
  property: PropertyAccessSubject,
  { includeSharedBrokers }: PropertyAccessPolicyOptions,
): boolean {
  if (actor.role === 'AGENT')
    return (
      property.responsibleId === actor.id ||
      (includeSharedBrokers && Boolean(property.brokerIds?.includes(actor.id)))
    )
  if (actor.role === 'PROPERTY_OWNER') return property.ownerId === actor.id
  return false
}
