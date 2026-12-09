import type { Prisma } from '@prisma/client'
import { lockAgendaEvent } from './agenda-visit-reservation'

export interface ShareAgendaParticipantsCommand {
  tenantId: string
  sourceId: string
  destinationId: string
  actorId: string
  now: Date
  revoke?: boolean
}

const openStatuses = ['CONFIRMED', 'PENDING', 'RESCHEDULE'] as const

// Adds or removes the destination as a participant of the source's upcoming events, in batches.
// Returns the events whose participants actually changed.
export async function shareAgendaEventParticipants(
  tx: Prisma.TransactionClient,
  { tenantId, sourceId, destinationId, actorId, now, revoke }: ShareAgendaParticipantsCommand,
): Promise<string[]> {
  const upcoming = {
    tenantId,
    responsibleId: sourceId,
    start: { gte: now },
    status: { in: [...openStatuses] },
  }
  const candidates = await tx.agendaEvent.findMany({
    where: upcoming,
    select: { id: true },
    orderBy: { id: 'asc' },
  })
  for (const { id } of candidates) await lockAgendaEvent(tx, tenantId, id)
  // Re-read after taking the locks: an event may have been rescheduled or reassigned meanwhile.
  const current = await tx.agendaEvent.findMany({
    where: { ...upcoming, id: { in: candidates.map(({ id }) => id) } },
    select: { id: true, ownerUserId: true },
  })
  const eligible = current.filter(({ ownerUserId }) => ownerUserId !== destinationId)
  const participating = new Set(
    (
      await tx.agendaEventParticipant.findMany({
        where: { userId: destinationId, eventId: { in: eligible.map(({ id }) => id) } },
        select: { eventId: true },
      })
    ).map(({ eventId }) => eventId),
  )
  const eventIds = eligible
    .map(({ id }) => id)
    .filter((id) => (revoke ? participating.has(id) : !participating.has(id)))
  if (!eventIds.length) return []
  if (revoke)
    await tx.agendaEventParticipant.deleteMany({
      where: { userId: destinationId, eventId: { in: eventIds } },
    })
  else
    await tx.agendaEventParticipant.createMany({
      data: eventIds.map((eventId) => ({ eventId, userId: destinationId })),
      skipDuplicates: true,
    })
  await tx.agendaEventAudit.createMany({
    data: eventIds.map((eventId) => ({
      tenantId,
      eventId,
      actorUserId: actorId,
      action: 'UPDATED' as const,
      changedFields: ['participants'],
    })),
  })
  return eventIds
}
