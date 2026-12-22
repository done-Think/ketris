import {
  prepareAgendaPropertySummary,
  withPreparedAgendaPropertySummary,
} from '../with-agenda-property-summaries'
import type { AgendaPropertyCatalog } from '../ports/agenda-property-catalog.port'
import type { AgendaEventRepository } from '../ports/agenda-event-repository.port'
import type { AgendaVisitReviewInvitations } from '../ports/agenda-visit-review-invitations.port'
import type { RecordAgendaEventOutcomeInput } from '../../types/use-case-inputs'

import {
  findManageableAgendaEvent,
  manageableAgendaEventTenantId,
} from '../find-manageable-agenda-event'
import {
  assertAgendaOutcomeAllowed,
  assertCanRecordAgendaOutcome,
} from '../../domain/agenda-outcome-rules'
import { AgendaEventNotFoundError } from '../../domain/errors'
import { visitReviewInvitationAction } from '../../domain/agenda-visit-review-rules'
import type { AgendaEvent } from '../../domain/agenda-event.entity'

export class RecordAgendaEventOutcomeUseCase {
  constructor(
    private readonly agendaEventRepository: AgendaEventRepository,
    private readonly propertyCatalog?: AgendaPropertyCatalog,
    private readonly now: () => Date = () => new Date(),
    private readonly reviewInvitations?: AgendaVisitReviewInvitations,
  ) {}

  async execute(input: RecordAgendaEventOutcomeInput) {
    const existing = await findManageableAgendaEvent(this.agendaEventRepository, input, input.id)
    if (!existing) throw new AgendaEventNotFoundError()

    assertCanRecordAgendaOutcome(input.actorRole, input.actorUserId, existing)
    assertAgendaOutcomeAllowed(existing, input.outcome, input.visitInterest, this.now())

    const propertySummary = await prepareAgendaPropertySummary(
      this.propertyCatalog,
      input,
      existing.propertyId,
    )

    const event = await this.agendaEventRepository.recordOutcome(
      manageableAgendaEventTenantId(input, existing),
      input.id,
      {
        outcome: input.outcome,
        expectedStatus: existing.status,
        visitInterest: input.visitInterest ?? null,
        notes: input.notes?.trim() || null,
        participantEmail: input.participantEmail,
        actorUserId: input.actorUserId,
      },
    )

    if (!event) throw new AgendaEventNotFoundError()

    const result = withPreparedAgendaPropertySummary(event, propertySummary)
    await this.syncReviewInvitation(result, input.outcome, input.actorUserId)
    return result
  }

  private async syncReviewInvitation(
    event: AgendaEvent,
    outcome: RecordAgendaEventOutcomeInput['outcome'],
    actorUserId: string,
  ): Promise<void> {
    const action = visitReviewInvitationAction(event, outcome)
    if (!this.reviewInvitations || !action) return

    if (action === 'cancel') {
      await this.reviewInvitations.cancel({
        tenantId: event.tenantId,
        visitId: event.id,
        actorUserId,
      })
      return
    }

    await this.reviewInvitations.issue({
      tenantId: event.tenantId,
      visitId: event.id,
      brokerId: event.responsibleId,
      recipientName: event.participantName,
      email: event.participantEmail ?? null,
      phone: event.participantPhone,
      propertyLabel: event.propertyLabel ?? event.freeFormPropertyReference,
      visitAt: event.start,
      actorUserId,
    })
  }
}
