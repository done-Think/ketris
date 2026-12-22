import type { ReviewSourceGateway } from '@server/reviews/public/reviews-container'

import { canAccessTicket } from '../domain/maintenance-policy'
import { providerReviewParticipation } from '../domain/maintenance-review-policy'
import type { MaintenanceActor } from '../types/maintenance-ticket'
import type { ReviewActor, ReviewParticipation } from '../types/maintenance-review'
import type { MaintenanceTicketRepository } from './ports/maintenance-ticket-repository.port'

function ticketReaderOf(reviewer: ReviewActor): MaintenanceActor {
  return {
    actorId: reviewer.userId,
    actorRole: reviewer.role,
    actorTenantId: reviewer.tenantId,
    actorName: '',
  }
}

export class MaintenanceReviewSource implements ReviewSourceGateway {
  readonly type = 'MAINTENANCE_TICKET'

  constructor(private readonly repository: MaintenanceTicketRepository) {}

  async findParticipation(
    ticketId: string,
    reviewer: ReviewActor,
  ): Promise<ReviewParticipation | null> {
    const actor = ticketReaderOf(reviewer)
    const ticket = await this.repository.findById(actor, ticketId)
    if (!ticket || !canAccessTicket(actor, ticket)) return null

    return providerReviewParticipation(actor, ticket)
  }
}
