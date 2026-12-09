import type {
  RespondToOpportunityInput,
  RespondToOpportunityOutput,
} from '../../types/respond-to-opportunity.use-case.types'
export type {
  RespondToOpportunityInput,
  RespondToOpportunityOutput,
} from '../../types/respond-to-opportunity.use-case.types'

import {
  InvalidStatusTransitionError,
  OpportunityNotAnswerableError,
  OpportunityNotFoundError,
} from '../../domain/errors'
import {
  canRespond,
  canRespondWith,
  statusForResponse,
} from '@shared/contracts/crm/opportunity-status'
import { assertOpportunityAccess, assertCrmAccess } from '../authorization'
import type { ActivityRepository } from '../ports/activity-repository.port'
import type { OpportunityEvents } from '../ports/opportunity-events.port'
import type { OpportunityRepository } from '../ports/opportunity-repository.port'

export class RespondToOpportunityUseCase {
  constructor(
    private readonly opportunityRepository: OpportunityRepository,
    private readonly activityRepository: ActivityRepository,
    private readonly events?: OpportunityEvents,
  ) {}

  async execute(input: RespondToOpportunityInput): Promise<RespondToOpportunityOutput> {
    assertCrmAccess(input.actorRole)
    const current = await this.opportunityRepository.findById(input.opportunityId)

    if (!current || current.tenantId !== input.actorTenantId) {
      throw new OpportunityNotFoundError()
    }

    assertOpportunityAccess(current, input.actorId ?? '', input.actorRole)

    if (!canRespond(current.status)) {
      throw new OpportunityNotAnswerableError(current.status)
    }

    const nextStatus = statusForResponse(input.action)

    if (!canRespondWith(current.status, input.action)) {
      throw new InvalidStatusTransitionError(current.status, nextStatus)
    }

    const opportunity = await this.opportunityRepository.update(current.id, {
      status: nextStatus,
    })

    const message = input.message?.trim()
    const activity = await this.activityRepository.create({
      opportunityId: current.id,
      type: 'PROPOSAL_ANSWERED',
      description: message ?? '',
      systemAction: input.action,
      authorId: input.actorId ?? null,
      authorName: input.actorName ?? null,
      previousStatus: current.status,
      newStatus: nextStatus,
    })

    await this.events?.proposalAnswered(
      current.id,
      input.action === 'ACCEPT'
        ? 'accepted'
        : input.action === 'REJECT'
          ? 'rejected'
          : 'moreInformation',
      input.actorId ?? null,
    )

    return { opportunity, activity }
  }
}
