import { randomUUID } from 'node:crypto'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'

const tokenService = new JoseTokenService()

export interface TenantIsolationFixture {
  tenantAId: string
  tenantBId: string
  tokenA: string
  tokenB: string
  ids: {
    contract: string
    contractParty: string
    contractDocument: string
    charge: string
    chargeReceipt: string
    ticket: string
    ticketAttachment: string
    provider: string
    property: string
    propertyEvent: string
    lead: string
    contact: string
    opportunity: string
    interaction: string
    event: string
    member: string
    invitation: string
  }
  attachmentKey: string[]
  cleanup: () => Promise<void>
}

async function createUser(tenantId: string, role: 'OWNER' | 'AGENT', label: string) {
  return prisma.user.create({
    data: {
      tenantId,
      name: `${label} ${role}`,
      email: `${randomUUID()}@isolation.test`,
      passwordHash: 'test-hash',
      role,
    },
  })
}

/**
 * Two agencies. The token belongs to the owner of tenant A, the highest role of an agency, so a
 * refusal in the matrix comes from the tenant boundary and never from a missing permission. Every
 * resource is created in tenant B.
 */
export async function createTenantIsolationFixture(): Promise<TenantIsolationFixture> {
  const tenantA = await prisma.tenant.create({
    data: { name: 'Isolation A', slug: `isolation-a-${randomUUID()}` },
  })
  const tenantB = await prisma.tenant.create({
    data: { name: 'Isolation B', slug: `isolation-b-${randomUUID()}` },
  })
  const ownerA = await createUser(tenantA.id, 'OWNER', 'A')
  const ownerB = await createUser(tenantB.id, 'OWNER', 'B')
  const member = await createUser(tenantB.id, 'AGENT', 'B')
  const tokenA = await tokenService.sign({
    id: ownerA.id,
    tenantId: ownerA.tenantId,
    name: ownerA.name,
    email: ownerA.email,
    role: ownerA.role,
    active: ownerA.active,
    membershipApprovedAt: ownerA.membershipApprovedAt,
  })

  const tokenB = await tokenService.sign({
    id: ownerB.id,
    tenantId: ownerB.tenantId,
    name: ownerB.name,
    email: ownerB.email,
    role: ownerB.role,
    active: ownerB.active,
    membershipApprovedAt: ownerB.membershipApprovedAt,
  })

  const property = await prisma.property.create({
    data: {
      tenantId: tenantB.id,
      responsibleId: ownerB.id,
      title: 'Imóvel do tenant B',
      purpose: 'RENT',
      type: 'APARTMENT',
      price: 2500,
      status: 'DRAFT',
      address: {
        create: {
          street: 'Rua B',
          number: '10',
          neighborhood: 'Centro',
          city: 'Curitiba',
          state: 'PR',
          zipCode: '80000000',
        },
      },
      media: { create: [{ url: 'https://cdn.ketris.dev/b.jpg', type: 'PHOTO', position: 0 }] },
    },
  })
  const propertyEvent = await prisma.propertyAuditEvent.create({
    data: {
      tenantId: tenantB.id,
      propertyId: property.id,
      actorUserId: ownerB.id,
      actorName: ownerB.name,
      actorRole: 'OWNER',
      action: 'UPDATED',
      changes: {},
    },
  })

  const opportunity = await prisma.opportunity.create({
    data: {
      tenantId: tenantB.id,
      propertyId: property.id,
      responsibleId: await propertyResponsibleId(prisma, property.id),
      interestedName: 'Interessado B',
      interestedEmail: 'interessado-b@example.com',
      proposedValue: 2500,
      status: 'ACCEPTED',
    },
  })
  const contract = await prisma.contract.create({
    data: {
      tenantId: tenantB.id,
      propertyId: property.id,
      sourceOpportunityId: opportunity.id,
      code: `ISO-${randomUUID()}`,
      type: 'RESIDENTIAL',
      amount: 2500,
      dueDay: 5,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      adjustmentIndex: 'IGPM',
      guaranteeType: 'DEPOSIT',
      status: 'ACTIVE',
      parties: {
        create: [
          {
            role: 'RENTER',
            name: 'Locatário B',
            cpf: '22222222222',
            email: 'locatario-b@example.com',
          },
        ],
      },
    },
    include: { parties: true },
  })
  const contractDocument = await prisma.contractDocument.create({
    data: { contractId: contract.id, name: 'contrato-b.pdf' },
  })

  const charge = await prisma.charge.create({
    data: {
      tenantId: tenantB.id,
      contractId: contract.id,
      code: `COB-ISO-${randomUUID().slice(0, 8)}`,
      description: 'Cobrança do tenant B',
      amount: 2500,
      dueDate: new Date('2026-11-05'),
    },
  })
  const chargeReceipt = await prisma.chargeReceipt.create({
    data: {
      tenantId: tenantB.id,
      chargeId: charge.id,
      objectKey: `charge-receipts/${tenantB.id}/${charge.id}/recibo.pdf`,
      fileName: 'recibo.pdf',
      contentType: 'application/pdf',
      sizeBytes: 10,
      sha256: 'a'.repeat(64),
    },
  })

  const ticket = await prisma.maintenanceTicket.create({
    data: {
      tenantId: tenantB.id,
      propertyId: property.id,
      category: 'PLUMBING',
      title: 'Vazamento no tenant B',
      description: 'Vazamento na pia',
      openedByName: ownerB.name,
    },
  })
  const attachmentKey = ['maintenance', tenantB.id, ticket.id, 'foto.png']
  const ticketAttachment = await prisma.maintenanceTicketAttachment.create({
    data: {
      ticketId: ticket.id,
      name: 'foto.png',
      url: `/api/maintenance/media/${attachmentKey.join('/')}`,
    },
  })
  const provider = await prisma.maintenanceProvider.create({
    data: { tenantId: tenantB.id, name: 'Encanador B', fingerprint: `fp-${randomUUID()}` },
  })

  const lead = await prisma.lead.create({
    data: {
      tenantId: tenantB.id,
      responsibleId: ownerB.id,
      name: 'Lead B',
      phone: '41999990000',
      interest: 'Apartamento',
      budget: 'R$ 3.000',
      source: 'WEBSITE',
    },
  })
  const contact = await prisma.contact.create({
    data: { tenantId: tenantB.id, name: 'Contato B', email: 'contato-b@example.com' },
  })
  const interaction = await prisma.crmInteraction.create({
    data: {
      tenantId: tenantB.id,
      leadId: lead.id,
      requestId: randomUUID(),
      channel: 'PHONE',
      status: 'STARTED',
      actorUserId: ownerB.id,
      actorName: ownerB.name,
    },
  })

  const event = await prisma.agendaEvent.create({
    data: {
      tenantId: tenantB.id,
      responsibleId: ownerB.id,
      createdById: ownerB.id,
      title: 'Visita do tenant B',
      start: new Date('2027-03-10T13:00:00.000Z'),
      end: new Date('2027-03-10T14:00:00.000Z'),
      participantName: 'Visitante B',
      participantPhone: '41988880000',
    },
  })

  const invitation = await prisma.teamInvitation.create({
    data: {
      tenantId: tenantB.id,
      userId: member.id,
      tokenHash: randomUUID(),
      expiresAt: new Date('2030-01-01'),
      createdById: ownerB.id,
      createdByName: ownerB.name,
    },
  })

  return {
    tenantAId: tenantA.id,
    tenantBId: tenantB.id,
    tokenA,
    tokenB,
    ids: {
      contract: contract.id,
      contractParty: contract.parties[0]!.id,
      contractDocument: contractDocument.id,
      charge: charge.id,
      chargeReceipt: chargeReceipt.id,
      ticket: ticket.id,
      ticketAttachment: ticketAttachment.id,
      provider: provider.id,
      property: property.id,
      propertyEvent: propertyEvent.id,
      lead: lead.id,
      contact: contact.id,
      opportunity: opportunity.id,
      interaction: interaction.id,
      event: event.id,
      member: member.id,
      invitation: invitation.id,
    },
    attachmentKey,
    cleanup: async () => {
      await prisma.tenant.deleteMany({ where: { id: { in: [tenantA.id, tenantB.id] } } })
    },
  }
}
