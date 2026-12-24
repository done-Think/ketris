import { prisma } from '@server/db/prisma'

import type {
  ContractEventData,
  MaintenanceEventData,
  MaintenanceProviderEventData,
  NotificationEventSource,
  ProposalEventData,
  ReviewEventData,
  ReviewInvitationEventData,
} from '../application/ports/notification-event-source.port'

export class PrismaNotificationEventSource implements NotificationEventSource {
  async proposal(id: string): Promise<ProposalEventData | null> {
    const row = await prisma.opportunity.findUnique({
      where: { id },
      select: {
        tenantId: true,
        responsibleId: true,
        interestedName: true,
        interestedEmail: true,
        property: { select: { title: true } },
      },
    })
    if (!row) return null
    return {
      tenantId: row.tenantId,
      propertyTitle: row.property.title,
      responsibleId: row.responsibleId,
      interestedName: row.interestedName,
      interestedEmail: row.interestedEmail,
    }
  }

  async contract(id: string): Promise<ContractEventData | null> {
    const row = await prisma.contract.findUnique({
      where: { id },
      select: {
        tenantId: true,
        tenant: { select: { name: true } },
        propertyId: true,
        property: { select: { title: true, responsibleId: true, ownerId: true } },
        parties: { select: { userId: true } },
      },
    })
    if (!row) return null
    return {
      tenantId: row.tenantId,
      agencyName: row.tenant.name,
      propertyId: row.propertyId,
      propertyTitle: row.property.title,
      responsibleId: row.property.responsibleId,
      ownerId: row.property.ownerId,
      partyUserIds: row.parties.flatMap((party) => (party.userId ? [party.userId] : [])),
    }
  }

  async maintenance(id: string): Promise<MaintenanceEventData | null> {
    const row = await prisma.maintenanceTicket.findUnique({
      where: { id },
      select: {
        tenantId: true,
        title: true,
        responsibleId: true,
        property: { select: { title: true, responsibleId: true, ownerId: true } },
        contract: {
          select: { parties: { where: { role: 'RENTER' }, select: { userId: true } } },
        },
      },
    })
    if (!row) return null
    return {
      tenantId: row.tenantId,
      propertyTitle: row.property.title,
      ticketTitle: row.title,
      responsibleIds: [
        row.property.responsibleId,
        ...(row.responsibleId ? [row.responsibleId] : []),
      ],
      ownerId: row.property.ownerId,
      renterUserIds: (row.contract?.parties ?? []).flatMap((party) =>
        party.userId ? [party.userId] : [],
      ),
    }
  }

  async maintenanceProvider(id: string): Promise<MaintenanceProviderEventData | null> {
    const row = await prisma.maintenanceProvider.findUnique({
      where: { id },
      select: { tenantId: true, name: true },
    })
    return row ? { tenantId: row.tenantId, providerName: row.name } : null
  }

  async reviewInvitation(id: string): Promise<ReviewInvitationEventData | null> {
    const row = await prisma.reviewInvitation.findUnique({
      where: { id },
      select: {
        tenantId: true,
        recipientUserId: true,
        recipientName: true,
        email: true,
        broker: { select: { name: true } },
        tenant: { select: { name: true } },
      },
    })
    if (!row) return null
    return {
      tenantId: row.tenantId,
      recipientUserId: row.recipientUserId,
      recipientName: row.recipientName,
      email: row.email,
      brokerName: row.broker.name,
      agencyName: row.tenant.name,
    }
  }

  async review(id: string): Promise<ReviewEventData | null> {
    const row = await prisma.review.findUnique({
      where: { id },
      select: {
        tenantId: true,
        subjectType: true,
        subjectBrokerId: true,
        reviewerType: true,
        sourceContractId: true,
        authorUserId: true,
        tenant: { select: { name: true } },
        subjectBroker: { select: { name: true } },
        author: { select: { tenantId: true } },
        invitation: { select: { recipientName: true, email: true } },
        dispute: { select: { requestedById: true } },
      },
    })
    if (!row) return null
    return {
      tenantId: row.tenantId,
      subjectType: row.subjectType,
      subjectBrokerId: row.subjectBrokerId,
      subjectName: row.subjectBroker?.name ?? row.tenant.name,
      reviewerType: row.reviewerType,
      sourceContractId: row.sourceContractId,
      authorUserId: row.authorUserId,
      authorTenantId: row.author?.tenantId ?? null,
      invitationRecipientName: row.invitation?.recipientName ?? null,
      invitationEmail: row.invitation?.email ?? null,
      disputeRequestedById: row.dispute?.requestedById ?? null,
    }
  }
}
