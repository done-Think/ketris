import { isAgencyStaff } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'

import { resolveAgendaReadScope } from '../../domain/agenda-access-rules'
import { isReviewableVisit } from '../../domain/agenda-visit-review-rules'
import { AgendaEventNotFoundError } from '../../domain/errors'
import type { GetAgendaEventInput } from '../../types/use-case-inputs'
import type { VisitReviewInvitationView } from '../../types/visit-review-invitation'
import type { AgendaEventRepository } from '../ports/agenda-event-repository.port'
import type { AgendaVisitReviewInvitations } from '../ports/agenda-visit-review-invitations.port'

export class GetAgendaVisitReviewInvitationUseCase {
  constructor(
    private readonly agendaEventRepository: AgendaEventRepository,
    private readonly reviewInvitations: AgendaVisitReviewInvitations,
  ) {}

  async execute(input: GetAgendaEventInput): Promise<VisitReviewInvitationView | null> {
    if (!isAgencyStaff(input.actorRole)) throw new ForbiddenError()

    const event = await this.agendaEventRepository.findByScopeAndId(
      resolveAgendaReadScope(input),
      input.id,
    )
    if (!event) throw new AgendaEventNotFoundError()
    if (!isReviewableVisit(event)) return null

    return this.reviewInvitations.find(event.tenantId, event.id)
  }
}
