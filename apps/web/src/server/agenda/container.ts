import 'server-only'

import { PrismaAgendaPropertyCatalog } from './infrastructure/prisma-agenda-property-catalog'
import { ListAgendaPropertiesUseCase } from './application/use-cases/list-agenda-properties.use-case'
import { PrismaUserRepository } from '@server/auth/public/user-repository'
import { PrismaAgendaPropertyLookup } from './infrastructure/prisma-agenda-property-lookup'

import { CancelAgendaEventUseCase } from './application/use-cases/cancel-agenda-event.use-case'
import { CreateAgendaEventUseCase } from './application/use-cases/create-agenda-event.use-case'
import { RecordAgendaEventOutcomeUseCase } from './application/use-cases/record-agenda-event-outcome.use-case'
import { GetAgendaEventUseCase } from './application/use-cases/get-agenda-event.use-case'
import { ListAgendaEventsUseCase } from './application/use-cases/list-agenda-events.use-case'
import { RescheduleAgendaEventUseCase } from './application/use-cases/reschedule-agenda-event.use-case'
import { UpdateAgendaEventUseCase } from './application/use-cases/update-agenda-event.use-case'
import { PrismaAgendaEventRepository } from './infrastructure/prisma-agenda-event.repository'
import { userDeactivationHooks } from '@server/composition/user-deactivation-hooks'
import { reviewsContainer } from '@server/reviews/public/reviews-container'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'
import { GetAgendaVisitReviewInvitationUseCase } from './application/use-cases/get-agenda-visit-review-invitation.use-case'
import type { AgendaVisitReviewInvitations } from './application/ports/agenda-visit-review-invitations.port'

const agendaEventRepository = new PrismaAgendaEventRepository()
const userRepository = new PrismaUserRepository(userDeactivationHooks)
const propertyRepository = new PrismaAgendaPropertyLookup()

const propertyCatalog = new PrismaAgendaPropertyCatalog()

async function reportingFailure(operation: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run()
  } catch (error) {
    failureReporter.report({ module: 'agenda', operation, error })
  }
}

const visitReviewInvitations: AgendaVisitReviewInvitations = {
  issue: (request) =>
    reportingFailure('issue_review_invitation', () =>
      reviewsContainer.issueVisitReviewInvitationUseCase.execute(request),
    ),
  cancel: (change) =>
    reportingFailure('cancel_review_invitation', () =>
      reviewsContainer.cancelVisitReviewInvitationUseCase.execute(change),
    ),
  find: (tenantId, visitId) =>
    reviewsContainer.getVisitReviewInvitationUseCase.execute(tenantId, visitId),
}

export const agendaContainer = {
  listAgendaPropertiesUseCase: new ListAgendaPropertiesUseCase(propertyCatalog),
  createAgendaEventUseCase: new CreateAgendaEventUseCase(
    agendaEventRepository,
    userRepository,
    propertyRepository,
    propertyCatalog,
  ),
  listAgendaEventsUseCase: new ListAgendaEventsUseCase(agendaEventRepository, propertyCatalog),
  getAgendaEventUseCase: new GetAgendaEventUseCase(agendaEventRepository, propertyCatalog),
  updateAgendaEventUseCase: new UpdateAgendaEventUseCase(
    agendaEventRepository,
    propertyRepository,
    userRepository,
    propertyCatalog,
  ),
  rescheduleAgendaEventUseCase: new RescheduleAgendaEventUseCase(
    agendaEventRepository,
    propertyCatalog,
  ),
  cancelAgendaEventUseCase: new CancelAgendaEventUseCase(agendaEventRepository, propertyCatalog),
  recordAgendaEventOutcomeUseCase: new RecordAgendaEventOutcomeUseCase(
    agendaEventRepository,
    propertyCatalog,
    undefined,
    visitReviewInvitations,
  ),
  getAgendaVisitReviewInvitationUseCase: new GetAgendaVisitReviewInvitationUseCase(
    agendaEventRepository,
    visitReviewInvitations,
  ),
}
