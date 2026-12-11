import type { PrismaClient } from '@prisma/client'

import { RENTER_TENANT_SLUG } from '../../src/shared/contracts/platform/system-tenants'
import type { JourneyEvidence, JourneyEvidenceInput } from '../types/journey-fixtures'

// The journey creates real data through the API on a disposable database; these helpers only
// read what was persisted and remove the agency afterwards.
function assertIsolatedDatabase() {
  if (process.env.KETRIS_E2E_ISOLATED_DB !== '1')
    throw new Error('A jornada completa só roda em um banco E2E isolado.')
}

export async function readJourneyEvidence(
  prisma: PrismaClient,
  { tenantId, contractId, propertyId }: JourneyEvidenceInput,
): Promise<JourneyEvidence> {
  assertIsolatedDatabase()
  const [tenant, users, property, contract, charges, chargeAudit, tickets, events, sessions] =
    await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { status: true, cnpj: true } }),
      prisma.user.findMany({ where: { tenantId }, select: { role: true } }),
      prisma.property.findFirst({
        where: { id: propertyId, tenantId },
        select: {
          status: true,
          _count: { select: { media: true } },
          auditEvents: { select: { action: true }, orderBy: { createdAt: 'asc' } },
        },
      }),
      prisma.contract.findFirst({
        where: { id: contractId, tenantId },
        select: {
          status: true,
          parties: { select: { role: true, signature: { select: { id: true } } } },
          _count: { select: { documents: true } },
          auditEvents: { select: { action: true }, orderBy: { createdAt: 'asc' } },
          sourceOpportunity: {
            select: {
              status: true,
              activities: { select: { type: true }, orderBy: { createdAt: 'asc' } },
            },
          },
        },
      }),
      prisma.charge.findMany({
        where: { tenantId },
        select: {
          id: true,
          type: true,
          status: true,
          amount: true,
          _count: { select: { receipts: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.chargeAuditEvent.findMany({
        where: { tenantId },
        select: { action: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.maintenanceTicket.findMany({
        where: { tenantId },
        select: { status: true, _count: { select: { activities: true } } },
      }),
      prisma.agendaEvent.findMany({ where: { tenantId }, select: { type: true, status: true } }),
      prisma.faceCheckSession.findMany({ where: { tenantId }, select: { status: true } }),
    ])
  return {
    tenant,
    userRoles: users.map((user) => user.role).sort(),
    property: property && {
      status: property.status,
      mediaCount: property._count.media,
      auditActions: property.auditEvents.map((event) => event.action),
    },
    opportunity: contract && {
      status: contract.sourceOpportunity.status,
      activityTypes: contract.sourceOpportunity.activities.map((activity) => activity.type),
    },
    contract: contract && {
      status: contract.status,
      partyRoles: contract.parties.map((party) => party.role).sort(),
      signatureCount: contract.parties.filter((party) => party.signature).length,
      documentCount: contract._count.documents,
      auditActions: contract.auditEvents.map((event) => event.action),
    },
    charges: charges.map((charge) => ({
      id: charge.id,
      type: charge.type,
      status: charge.status,
      amount: Number(charge.amount),
      receiptCount: charge._count.receipts,
    })),
    chargeAuditActions: chargeAudit.map((event) => event.action),
    maintenance: tickets.map((ticket) => ({
      status: ticket.status,
      activityCount: ticket._count.activities,
    })),
    agenda: events.map((event) => ({ kind: event.type ?? 'OTHER', status: event.status })),
    faceCheckSessions: sessions,
  }
}

// Agenda only accepts an outcome after the event starts and only schedules with advance notice, so
// the journey moves its visit to the past instead of waiting for the clock.
export async function moveJourneyEventToPast(prisma: PrismaClient, eventId: string) {
  assertIsolatedDatabase()
  const start = new Date(Date.now() - 2 * 60 * 60 * 1000)
  await prisma.agendaEvent.update({
    where: { id: eventId },
    data: { start, end: new Date(start.getTime() + 60 * 60 * 1000) },
  })
  return null
}

export async function cleanupJourney(prisma: PrismaClient, tenantIds: string[]) {
  assertIsolatedDatabase()
  if (!tenantIds.length) return null
  const where = { tenantId: { in: tenantIds } }
  // Financial and contract records are kept on tenant deletion by design; remove them first.
  await prisma.$transaction([
    prisma.chargeAuditEvent.deleteMany({ where }),
    prisma.charge.updateMany({ where, data: { currentReceiptId: null } }),
    prisma.chargeReceipt.deleteMany({ where }),
    prisma.charge.deleteMany({ where }),
    prisma.maintenanceTicket.deleteMany({ where }),
    prisma.faceCheckSession.deleteMany({ where }),
    prisma.contractSignature.deleteMany({ where: { contractParty: { contract: where } } }),
    prisma.contract.deleteMany({ where }),
    prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } }),
  ])
  return null
}

// Renter sign-up needs the system tenant that `prisma db seed` creates; the E2E database only runs
// the migrations, so the journeys ensure it the same way the seed does.
export async function ensureRenterSystemTenant(prisma: PrismaClient) {
  assertIsolatedDatabase()
  await prisma.tenant.upsert({
    where: { slug: RENTER_TENANT_SLUG },
    update: {},
    create: { slug: RENTER_TENANT_SLUG, name: 'Locatários Ketris' },
  })
  return null
}
