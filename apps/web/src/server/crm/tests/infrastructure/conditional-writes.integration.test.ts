import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { LeadAlreadyConvertedError, OpportunityStatusChangedError } from '../../domain/errors'
import { PrismaLeadRepository } from '../../infrastructure/prisma-lead.repository'
import { PrismaOpportunityRepository } from '../../infrastructure/prisma-opportunity.repository'
import type { CrmScope } from '../../types/prisma'

describe('CRM writes that depend on what was read (integration)', () => {
  let tenantId: string
  let ownerId: string
  let propertyId: string
  let scope: CrmScope

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Conditional writes', slug: `crm-conditional-${randomUUID()}` },
    })
    tenantId = tenant.id
    const owner = await prisma.user.create({
      data: {
        tenantId,
        name: 'Owner',
        email: `crm-conditional-${randomUUID()}@example.test`,
        passwordHash: 'unused',
        role: 'OWNER',
      },
    })
    ownerId = owner.id
    const property = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: ownerId,
        title: 'Conditional property',
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 1000,
      },
    })
    propertyId = property.id
    scope = { actorTenantId: tenantId, actorId: ownerId, actorRole: 'OWNER' }
  })

  afterAll(async () => {
    if (tenantId) {
      await prisma.lead.deleteMany({ where: { tenantId } })
      await prisma.opportunity.deleteMany({ where: { tenantId } })
      await prisma.property.deleteMany({ where: { tenantId } })
      await prisma.tenant.delete({ where: { id: tenantId } })
    }
    await prisma.$disconnect()
  })

  function storedOpportunity(status: 'SENT' | 'ACCEPTED') {
    return prisma.opportunity.create({
      data: {
        tenantId,
        propertyId,
        responsibleId: ownerId,
        interestedName: 'Interested',
        interestedEmail: `interested-${randomUUID()}@example.test`,
        proposedValue: 950,
        status,
      },
    })
  }

  function storedLead(opportunityId: string | null) {
    return prisma.lead.create({
      data: {
        tenantId,
        responsibleId: ownerId,
        name: 'Lead',
        phone: '11999999999',
        interest: 'Apartment',
        budget: 'To be agreed',
        source: 'WEBSITE',
        opportunityId,
      },
    })
  }

  function updateOpportunity(id: string, expectedStatus: 'SENT') {
    return prisma.$transaction((tx) =>
      new PrismaOpportunityRepository(tx, scope).update(id, { status: 'REJECTED' }, expectedStatus),
    )
  }

  function markConverted(leadId: string, opportunityId: string) {
    return prisma.$transaction((tx) =>
      new PrismaLeadRepository(tx, scope).markConverted(leadId, opportunityId),
    )
  }

  it('refuses a status change when the stored status is no longer the one that was read', async () => {
    const opportunity = await storedOpportunity('ACCEPTED')

    await expect(updateOpportunity(opportunity.id, 'SENT')).rejects.toThrow(
      OpportunityStatusChangedError,
    )

    expect(
      (await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).status,
    ).toBe('ACCEPTED')
    expect(await prisma.crmAuditEvent.count({ where: { entityId: opportunity.id } })).toBe(0)
  })

  it('applies the status change while the stored status is still the one that was read', async () => {
    const opportunity = await storedOpportunity('SENT')

    const updated = await updateOpportunity(opportunity.id, 'SENT')

    expect(updated.status).toBe('REJECTED')
    expect(
      (await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).status,
    ).toBe('REJECTED')
  })

  it('still reports a missing opportunity as not found', async () => {
    await expect(updateOpportunity(randomUUID(), 'SENT')).rejects.toMatchObject({ code: 'P2025' })
  })

  it('refuses to link a lead that another request already converted', async () => {
    const first = await storedOpportunity('SENT')
    const second = await storedOpportunity('SENT')
    const lead = await storedLead(first.id)

    await expect(markConverted(lead.id, second.id)).rejects.toThrow(LeadAlreadyConvertedError)

    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).opportunityId).toBe(
      first.id,
    )
  })

  it('links a lead that has not been converted yet', async () => {
    const opportunity = await storedOpportunity('SENT')
    const lead = await storedLead(null)

    const converted = await markConverted(lead.id, opportunity.id)

    expect(converted).toMatchObject({ opportunityId: opportunity.id, stage: 'PROPOSAL' })
  })
})
