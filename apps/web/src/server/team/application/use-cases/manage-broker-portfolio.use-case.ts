import {
  CannotDeactivateSelfFromTeamError,
  EmptyTransferError,
  InvalidTransferDestinationError,
  TeamMemberNotFoundError,
} from '../../domain/errors'
import type { TeamActor, TeamTransferResult } from '../../types/team'
import type {
  BrokerInput,
  ShareBrokerPortfolioInput,
  DeactivateBrokerInput,
  TransferBrokerPortfolioInput,
} from '../../types/use-case-inputs'
import type { TeamPlanCapacity } from '../ports/team-plan-capacity.port'
import type { TeamRepository } from '../ports/team-repository.port'
import { assertTeamManager, teamActorIdentity } from '../team-access'

async function assertTransferPeople(
  repository: TeamRepository,
  actor: TeamActor,
  brokerId: string,
  destinationId: string,
  allowActorAsSource = false,
) {
  const [source, destination] = await Promise.all([
    repository.findStaffUser(actor.actorTenantId, brokerId),
    repository.findStaffUser(actor.actorTenantId, destinationId),
  ])
  const isActorSource = allowActorAsSource && source?.id === actor.actorId
  if (!source || (source.role !== 'AGENT' && !isActorSource)) throw new TeamMemberNotFoundError()
  if (
    !destination ||
    destination.id === source.id ||
    !destination.active ||
    destination.pendingInvitation
  )
    throw new InvalidTransferDestinationError()

  return source
}

export class TransferBrokerPortfolioUseCase {
  constructor(
    private readonly repository: TeamRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: TransferBrokerPortfolioInput): Promise<TeamTransferResult> {
    await assertTeamManager(this.repository, input)
    if (!Object.values(input.items).some(Boolean)) throw new EmptyTransferError()
    await assertTransferPeople(this.repository, input, input.brokerId, input.destinationId, true)
    const actor = await teamActorIdentity(this.repository, input)

    return this.repository.transfer({
      tenantId: input.actorTenantId,
      sourceId: input.brokerId,
      destinationId: input.destinationId,
      items: input.items,
      opportunityScope: 'open',
      reason: 'MANUAL',
      actor,
      now: this.now(),
    })
  }
}

export class ShareBrokerPortfolioUseCase {
  constructor(
    private readonly repository: TeamRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ShareBrokerPortfolioInput): Promise<TeamTransferResult> {
    await assertTeamManager(this.repository, input)
    if (!Object.values(input.items).some(Boolean)) throw new EmptyTransferError()
    for (const destinationId of input.destinationIds) {
      await assertTransferPeople(this.repository, input, input.brokerId, destinationId, true)
      const destination = await this.repository.findStaffUser(input.actorTenantId, destinationId)
      if (destination?.role !== 'AGENT') throw new InvalidTransferDestinationError()
    }
    if (!input.destinationIds.length || input.destinationIds.length > 50)
      throw new InvalidTransferDestinationError()
    const actor = await teamActorIdentity(this.repository, input)
    return this.repository.sharePortfolio({
      tenantId: input.actorTenantId,
      sourceId: input.brokerId,
      destinationIds: [...new Set(input.destinationIds)],
      revoke: input.revoke ?? false,
      items: input.items,
      actor,
      now: this.now(),
    })
  }
}

export class DeactivateBrokerUseCase {
  constructor(
    private readonly repository: TeamRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: DeactivateBrokerInput): Promise<TeamTransferResult> {
    await assertTeamManager(this.repository, input)
    if (input.brokerId === input.actorId) throw new CannotDeactivateSelfFromTeamError()
    const source = await assertTransferPeople(
      this.repository,
      input,
      input.brokerId,
      input.destinationId,
    )
    if (!source.active) throw new TeamMemberNotFoundError()
    const actor = await teamActorIdentity(this.repository, input)

    return this.repository.deactivateWithTransfer({
      tenantId: input.actorTenantId,
      sourceId: input.brokerId,
      destinationId: input.destinationId,
      items: { properties: true, leads: true, opportunities: true, futureEvents: true },
      opportunityScope: 'all',
      reason: 'DEACTIVATION',
      actor,
      now: this.now(),
    })
  }
}

export class ActivateBrokerUseCase {
  constructor(
    private readonly repository: TeamRepository,
    private readonly planCapacity: TeamPlanCapacity,
  ) {}

  async execute(input: BrokerInput): Promise<void> {
    await assertTeamManager(this.repository, input)
    const broker = await this.repository.findStaffUser(input.actorTenantId, input.brokerId)
    if (!broker || broker.role !== 'AGENT') throw new TeamMemberNotFoundError()
    if (!broker.active) await this.planCapacity.assertCanAddBroker(input.actorTenantId)
    await this.repository.activate(input.actorTenantId, input.brokerId, input.actorId)
  }
}
