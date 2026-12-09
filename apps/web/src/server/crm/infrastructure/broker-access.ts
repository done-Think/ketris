import type { Prisma } from '@prisma/client'

export interface CrmBrokerAccessCommand {
  tenantId: string
  sourceId: string
  destinationId: string
  items: { leads?: boolean; opportunities?: boolean }
  revoke?: boolean
}

export async function updateCrmBrokerAccess(
  tx: Prisma.TransactionClient,
  { tenantId, sourceId, destinationId, items, revoke }: CrmBrokerAccessCommand,
) {
  const sourceAccess = {
    OR: [{ responsibleId: sourceId }, { brokerAccess: { some: { tenantId, userId: sourceId } } }],
  }
  const leads = items.leads
    ? await tx.lead.findMany({
        where: { tenantId, ...sourceAccess },
        select: { id: true, opportunityId: true, responsibleId: true },
      })
    : []
  const opportunities = await tx.opportunity.findMany({
    where: {
      tenantId,
      OR: [
        ...(items.opportunities
          ? [
              {
                ...sourceAccess,
                ...(revoke
                  ? {}
                  : {
                      archivedAt: null,
                      status: { not: 'REJECTED' as const },
                      contracts: { none: { status: { not: 'CANCELED' as const } } },
                    }),
              },
            ]
          : []),
        { id: { in: leads.flatMap((lead) => (lead.opportunityId ? [lead.opportunityId] : [])) } },
      ],
    },
    select: { id: true, responsibleId: true },
  })
  const existingLeads = new Set(
    (
      await tx.leadBrokerAccess.findMany({
        where: { tenantId, userId: destinationId, leadId: { in: leads.map((lead) => lead.id) } },
        select: { leadId: true },
      })
    ).map((access) => access.leadId),
  )
  const existingOpportunities = new Set(
    (
      await tx.opportunityBrokerAccess.findMany({
        where: {
          tenantId,
          userId: destinationId,
          opportunityId: { in: opportunities.map((opportunity) => opportunity.id) },
        },
        select: { opportunityId: true },
      })
    ).map((access) => access.opportunityId),
  )
  const leadIds = leads
    .filter(
      (lead) =>
        lead.responsibleId !== destinationId &&
        (revoke ? existingLeads.has(lead.id) : !existingLeads.has(lead.id)),
    )
    .map((lead) => lead.id)
  const opportunityIds = opportunities
    .filter(
      (opportunity) =>
        opportunity.responsibleId !== destinationId &&
        (revoke
          ? existingOpportunities.has(opportunity.id)
          : !existingOpportunities.has(opportunity.id)),
    )
    .map((opportunity) => opportunity.id)
  if (revoke) {
    await tx.leadBrokerAccess.deleteMany({
      where: { tenantId, userId: destinationId, leadId: { in: leadIds } },
    })
    await tx.opportunityBrokerAccess.deleteMany({
      where: { tenantId, userId: destinationId, opportunityId: { in: opportunityIds } },
    })
  } else {
    if (leadIds.length)
      await tx.leadBrokerAccess.createMany({
        data: leadIds.map((leadId) => ({ tenantId, leadId, userId: destinationId })),
        skipDuplicates: true,
      })
    if (opportunityIds.length)
      await tx.opportunityBrokerAccess.createMany({
        data: opportunityIds.map((opportunityId) => ({
          tenantId,
          opportunityId,
          userId: destinationId,
        })),
        skipDuplicates: true,
      })
  }
  return { leadIds, opportunityIds }
}

export async function recordCrmBrokerAccessAudit(
  tx: Prisma.TransactionClient,
  {
    tenantId,
    actorId,
    leadIds,
    opportunityIds,
  }: { tenantId: string; actorId: string; leadIds: string[]; opportunityIds: string[] },
) {
  for (const [entityType, ids] of [
    ['LEAD', leadIds],
    ['OPPORTUNITY', opportunityIds],
  ] as const) {
    if (ids.length)
      await tx.crmAuditEvent.createMany({
        data: ids.map((entityId) => ({
          tenantId,
          entityType,
          entityId,
          actorUserId: actorId,
          actorRole: 'OWNER',
          action: 'UPDATED',
          changedFields: ['brokerAccess'],
        })),
      })
  }
}
