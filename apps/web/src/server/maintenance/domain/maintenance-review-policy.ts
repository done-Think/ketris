import { isAgencyManager } from '@server/auth/domain/roles'

import type { MaintenanceActor, MaintenanceTicket } from '../types/maintenance-ticket'
import type { ReviewActor, ReviewCriterion, ReviewParticipation } from '../types/maintenance-review'
import { canAccessTicket } from './maintenance-policy'

export const AGENCY_PROVIDER_CRITERIA: readonly ReviewCriterion[] = ['QUALITY', 'DEADLINE', 'PRICE']
export const RENTER_PROVIDER_CRITERIA: readonly ReviewCriterion[] = ['SERVICE', 'RESOLUTION']

export function reviewActorOf(actor: MaintenanceActor): ReviewActor {
  return { userId: actor.actorId, role: actor.actorRole, tenantId: actor.actorTenantId }
}

export function providerReviewCriteria(
  actor: MaintenanceActor,
  ticket: MaintenanceTicket,
): ReviewCriterion[] {
  if (!canAccessTicket(actor, ticket)) return []
  if (isAgencyManager(actor.actorRole) && ticket.tenantId === actor.actorTenantId)
    return [...AGENCY_PROVIDER_CRITERIA]
  if (actor.actorRole === 'RENTER') return [...RENTER_PROVIDER_CRITERIA]

  return []
}

export function providerReviewCompletedAt(ticket: MaintenanceTicket): Date | null {
  return ticket.status === 'RESOLVED' && !ticket.deletedAt ? ticket.resolvedAt : null
}

export function providerReviewParticipation(
  actor: MaintenanceActor,
  ticket: MaintenanceTicket,
): ReviewParticipation {
  const providerId = ticket.provider?.id

  return {
    tenantId: ticket.tenantId,
    subject: providerId ? { type: 'MAINTENANCE_PROVIDER', id: providerId } : null,
    criteria: providerReviewCriteria(actor, ticket),
    completedAt: providerReviewCompletedAt(ticket),
  }
}
