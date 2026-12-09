import type { Prisma } from '@prisma/client'
import { shareAgendaEventParticipants } from '@server/agenda/public/participants'
import { recordUserAudit } from '@server/auth/public/user-audit'
import {
  lockCrmTenant,
  recordCrmBrokerAccessAudit,
  updateCrmBrokerAccess,
} from '@server/crm/public/broker-access'
import { sharePropertyBrokerAccess } from '@server/properties/public/broker-access'
import { InvalidTransferDestinationError, TeamMemberNotFoundError } from '../domain/errors'
import type { TeamPortfolioAccessCommand } from '../types/team-repository'
import type { TeamTransferResult } from '../types/team'
import { lockPortfolioPeople } from './property-portfolio'

// The team module only orchestrates: each module owns the writes to its own tables.
export async function shareBrokerPortfolio(
  tx: Prisma.TransactionClient,
  command: TeamPortfolioAccessCommand,
): Promise<TeamTransferResult> {
  const { tenantId, sourceId, destinationId, items, actor, now, revoke } = command
  await lockCrmTenant(tx, tenantId)
  await lockPortfolioPeople(tx, command)
  const source = await tx.user.findFirst({
    where: { tenantId, id: sourceId, OR: [{ role: 'AGENT' }, { role: 'OWNER', id: actor.id }] },
    select: { id: true },
  })
  if (!source) throw new TeamMemberNotFoundError()
  const destination = await tx.user.findFirst({
    where: { tenantId, id: destinationId, role: 'AGENT' },
    select: { id: true },
  })
  if (!destination || sourceId === destinationId) throw new InvalidTransferDestinationError()
  const result: TeamTransferResult = {
    propertyIds: [],
    leadIds: [],
    opportunityIds: [],
    eventIds: [],
  }
  if (items.properties)
    result.propertyIds = await sharePropertyBrokerAccess(tx, {
      tenantId,
      sourceId,
      destinationId,
      actorId: actor.id,
      revoke,
    })
  const crmAccess = await updateCrmBrokerAccess(tx, {
    tenantId,
    sourceId,
    destinationId,
    items,
    revoke,
  })
  result.leadIds = crmAccess.leadIds
  result.opportunityIds = crmAccess.opportunityIds
  if (items.futureEvents)
    result.eventIds = await shareAgendaEventParticipants(tx, {
      tenantId,
      sourceId,
      destinationId,
      actorId: actor.id,
      now,
      revoke,
    })
  await recordCrmBrokerAccessAudit(tx, {
    tenantId,
    actorId: actor.id,
    leadIds: result.leadIds,
    opportunityIds: result.opportunityIds,
  })
  await recordUserAudit(tx, {
    tenantId,
    userId: destinationId,
    action: 'UPDATED',
    actor: { kind: 'USER', id: actor.id },
    changedFields: Object.entries(items)
      .filter(([, selected]) => selected)
      .map(([field]) => field),
  })
  return result
}
