import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { PrismaActivityRepository } from '@server/crm/infrastructure/prisma-activity.repository'
import { PrismaOpportunityRepository } from '@server/crm/infrastructure/prisma-opportunity.repository'
import { prisma } from '@server/db/prisma'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PATCH as editContact } from '../../contacts/[id]/route'
import { POST as createContact, GET as listContacts } from '../../contacts/route'
import { POST as convertLead } from '../../leads/[id]/convert/route'
import { PATCH as editLead } from '../../leads/[id]/route'
import { GET as listLeads, POST as createLead } from '../../leads/route'
import {
  DELETE as deleteOpportunity,
  PATCH as editOpportunity,
} from '../../opportunities/[id]/route'
import { POST as createOpportunity, GET as listOpportunities } from '../../opportunities/route'
import { GET as getProperty } from '../../properties/[id]/route'
import { GET as listProperties } from '../../properties/route'

describe('CRM consistency, pagination and authorization', () => {
  const tenants: string[] = []
  let tenantId: string,
    otherTenantId: string,
    ownerId: string,
    agentId: string,
    otherAgentId: string
  let ownerToken: string,
    agentToken: string,
    otherAgentToken: string,
    propertyId: string,
    otherPropertyId: string,
    foreignPropertyId: string
  const tokenService = new JoseTokenService()
  const context = (id: string) => ({ params: Promise.resolve({ id }) })
  const request = (token: string, method: string, path: string, body?: unknown) =>
    new NextRequest('http://localhost/api/crm/' + path, {
      method,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  beforeAll(async () => {
    for (const name of ['CRM regressions', 'Foreign CRM']) {
      const tenant = await prisma.tenant.create({
        data: { name: name, slug: 'crm-regressions-' + randomUUID() },
      })
      tenants.push(tenant.id)
    }
    ;[tenantId, otherTenantId] = tenants
    const user = (name: string, role: 'OWNER' | 'AGENT', tenant = tenantId) =>
      prisma.user.create({
        data: {
          tenantId: tenant,
          name: name,
          role,
          email: randomUUID() + '@crm.test',
          passwordHash: 'not-used',
          emailVerifiedAt: new Date(),
          membershipApprovedAt: new Date(),
        },
      })
    const owner = await user('Gestora', 'OWNER'),
      agent = await user('Corretor José', 'AGENT'),
      otherAgent = await user('Outra corretora', 'AGENT'),
      foreign = await user('Foreign', 'OWNER', otherTenantId)
    ownerId = owner.id
    agentId = agent.id
    otherAgentId = otherAgent.id
    ownerToken = await tokenService.sign(owner)
    agentToken = await tokenService.sign(agent)
    otherAgentToken = await tokenService.sign(otherAgent)
    const property = (responsibleId: string, title: string, tenant = tenantId) =>
      prisma.property.create({
        data: {
          tenantId: tenant,
          responsibleId,
          title,
          purpose: 'RENT',
          type: 'APARTMENT',
          price: 1800.45,
          status: 'DRAFT',
        },
      })
    propertyId = (await property(agentId, 'Apartamento não publicado')).id
    otherPropertyId = (await property(otherAgentId, 'Casa de outra corretora')).id
    foreignPropertyId = (await property(foreign.id, 'Imóvel estrangeiro', otherTenantId)).id
  })
  afterEach(() => vi.restoreAllMocks())
  afterAll(async () => {
    await prisma.lead.deleteMany({ where: { tenantId: { in: tenants } } })
    await prisma.contract.deleteMany({ where: { tenantId: { in: tenants } } })
    await prisma.opportunity.deleteMany({ where: { tenantId: { in: tenants } } })
    await prisma.property.deleteMany({ where: { tenantId: { in: tenants } } })
    await prisma.tenant.deleteMany({ where: { id: { in: tenants } } })
    await prisma.$disconnect()
  })
  const payload = (extra = {}) => ({
    propertyId,
    leadName: 'Interessada',
    leadEmail: randomUUID() + '@crm.test',
    proposedValue: 1800.45,
    ...extra,
  })

  it('lists and validates only available managed properties when creating leads', async () => {
    const ids = [propertyId, otherPropertyId, foreignPropertyId]
    await prisma.property.updateMany({ where: { id: { in: ids } }, data: { status: 'PUBLISHED' } })
    const body = {
      name: 'Selected property lead fixture',
      phone: '(11) 99999-0000',
      propertyId,
      interest: 'Untrusted title',
      budget: 'R$ 1.800,45',
      source: 'OTHER',
    }
    try {
      const page = await (
        await listProperties(request(agentToken, 'GET', 'properties?status=PUBLISHED'))
      ).json()
      expect(page.properties.map((item: { id: string }) => item.id)).toEqual([propertyId])
      const response = await createLead(request(ownerToken, 'POST', 'leads', body))
      expect(response.status).toBe(201)
      const { lead } = await response.json()
      expect(lead).toMatchObject({
        propertyId,
        responsibleId: agentId,
        interest: 'Apartamento não publicado',
      })
      for (const id of [otherPropertyId, foreignPropertyId]) {
        const denied = await createLead(
          request(agentToken, 'POST', 'leads', { ...body, propertyId: id }),
        )
        expect(denied.status).toBe(404)
      }
      for (const status of ['DRAFT', 'RENTED', 'SOLD', 'INACTIVE'] as const) {
        await prisma.property.update({ where: { id: propertyId }, data: { status } })
        const denied = await createLead(request(agentToken, 'POST', 'leads', body))
        expect(denied.status).toBe(404)
      }
      const unavailable = await (
        await listProperties(request(agentToken, 'GET', 'properties?status=PUBLISHED'))
      ).json()
      expect(unavailable.properties).toEqual([])
      expect(await prisma.lead.count({ where: { name: body.name, tenantId } })).toBe(1)
    } finally {
      await prisma.lead.deleteMany({ where: { name: body.name, tenantId } })
      await prisma.property.updateMany({ where: { id: { in: ids } }, data: { status: 'DRAFT' } })
    }
  })

  it('keeps agent-created contacts visible without granting access to another agent', async () => {
    const response = await createContact(
      request(agentToken, 'POST', 'contacts', {
        name: 'Contato próprio',
        email: randomUUID() + '@crm.test',
      }),
    )
    expect(response.status).toBe(201)
    const { contact } = await response.json()
    const own = await (
      await listContacts(request(agentToken, 'GET', 'contacts?q=Contato%20próprio'))
    ).json()
    expect(own.contacts.map((item: { id: string }) => item.id)).toContain(contact.id)
    const others = await (
      await listContacts(request(otherAgentToken, 'GET', 'contacts?q=Contato%20próprio'))
    ).json()
    expect(others.contacts).toEqual([])
    expect(
      (
        await editContact(
          request(otherAgentToken, 'PATCH', 'contacts/' + contact.id, { name: 'Denied' }),
          context(contact.id),
        )
      ).status,
    ).toBe(404)
    expect(
      (
        await editContact(
          request(agentToken, 'PATCH', 'contacts/' + contact.id, { name: 'Nome atualizado' }),
          context(contact.id),
        )
      ).status,
    ).toBe(200)
    const event = await prisma.crmAuditEvent.findFirst({
      where: { entityId: contact.id, action: 'CREATED' },
    })
    expect(event).toMatchObject({ tenantId, actorUserId: agentId, actorRole: 'AGENT' })
  })

  it('synchronizes contact details both ways, including across linked opportunities, without crossing tenants', async () => {
    const contact = await prisma.contact.create({
      data: { tenantId, name: 'Original', email: randomUUID() + '@crm.test', type: 'RENTER' },
    })
    const first = await (
      await createOpportunity(
        request(
          ownerToken,
          'POST',
          'opportunities',
          payload({ contactId: contact.id, responsibleId: agentId }),
        ),
      )
    ).json()
    const second = await (
      await createOpportunity(
        request(
          ownerToken,
          'POST',
          'opportunities',
          payload({ contactId: contact.id, propertyId: otherPropertyId }),
        ),
      )
    ).json()
    expect(first.opportunity.leadName).toBe('Original')
    await editContact(
      request(ownerToken, 'PATCH', 'contacts/' + contact.id, {
        name: 'Atualizado no contato',
        phone: '11988888888',
      }),
      context(contact.id),
    )
    expect(
      (await prisma.opportunity.findUniqueOrThrow({ where: { id: first.opportunity.id } }))
        .interestedName,
    ).toBe('Atualizado no contato')
    const email = randomUUID() + '@crm.test'
    const response = await editOpportunity(
      request(ownerToken, 'PATCH', 'opportunities/' + first.opportunity.id, {
        leadEmail: email,
        leadPhone: null,
      }),
      context(first.opportunity.id),
    )
    expect(response.status).toBe(200)
    expect(await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } })).toMatchObject({
      email,
      phone: null,
    })
    expect(
      await prisma.opportunity.findUniqueOrThrow({ where: { id: second.opportunity.id } }),
    ).toMatchObject({ interestedEmail: email, interestedPhone: null })
    const foreign = await prisma.contact.create({
      data: {
        tenantId: otherTenantId,
        name: 'Foreign',
        email: randomUUID() + '@crm.test',
        type: 'RENTER',
      },
    })
    expect(
      (
        await editOpportunity(
          request(ownerToken, 'PATCH', 'opportunities/' + first.opportunity.id, {
            contactId: foreign.id,
          }),
          context(first.opportunity.id),
        )
      ).status,
    ).toBe(404)
    expect(
      (await prisma.opportunity.findUniqueOrThrow({ where: { id: first.opportunity.id } }))
        .contactId,
    ).toBe(contact.id)
  })

  it('rolls back the write and audit if activity insertion fails', async () => {
    const created = await (
      await createOpportunity(
        request(ownerToken, 'POST', 'opportunities', payload({ status: 'SENT' })),
      )
    ).json()
    const id = created.opportunity.id
    const audits = await prisma.crmAuditEvent.count({ where: { entityId: id } })
    vi.spyOn(PrismaActivityRepository.prototype, 'create').mockRejectedValueOnce(
      new Error('Forced audit failure'),
    )
    const response = await editOpportunity(
      request(ownerToken, 'PATCH', 'opportunities/' + id, { status: 'ACCEPTED' }),
      context(id),
    )
    expect(response.status).toBe(500)
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id } })).status).toBe('SENT')
    expect(await prisma.crmAuditEvent.count({ where: { entityId: id } })).toBe(audits)
  })

  async function changeStatusConcurrentlyAfterBothRead(targets: readonly string[]) {
    const created = await (
      await createOpportunity(
        request(ownerToken, 'POST', 'opportunities', payload({ status: 'SENT' })),
      )
    ).json()
    const id: string = created.opportunity.id
    const findById = PrismaOpportunityRepository.prototype.findById
    let reads = 0
    let releaseReads = () => {}
    const bothRead = new Promise<void>((resolve) => {
      releaseReads = resolve
    })
    vi.spyOn(PrismaOpportunityRepository.prototype, 'findById').mockImplementation(async function (
      this: PrismaOpportunityRepository,
      opportunityId: string,
    ) {
      const found = await findById.call(this, opportunityId)
      reads += 1
      if (reads === 2) releaseReads()
      if (reads <= 2)
        await Promise.race([bothRead, new Promise((resolve) => setTimeout(resolve, 300))])
      return found
    })

    const responses = await Promise.all(
      targets.map((status) =>
        editOpportunity(
          request(ownerToken, 'PATCH', 'opportunities/' + id, { status }),
          context(id),
        ),
      ),
    )
    const transitions = await prisma.opportunityActivity.findMany({
      where: { opportunityId: id, type: 'STATUS_CHANGE' },
      select: { previousStatus: true, newStatus: true },
    })
    const stored = (await prisma.opportunity.findUniqueOrThrow({ where: { id } })).status
    return { responses, transitions, stored }
  }

  it('accepts only one of two concurrent status changes and records only the real transition', async () => {
    const targets = ['ACCEPTED', 'REJECTED'] as const

    const { responses, transitions, stored } = await changeStatusConcurrentlyAfterBothRead(targets)

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
    const winner = targets[responses.findIndex((response) => response.status === 200)]
    const loser = responses.find((response) => response.status === 409)
    expect(['INVALID_STATUS_TRANSITION', 'OPPORTUNITY_STATUS_CHANGED']).toContain(
      (await loser?.json()).error.code,
    )
    expect(stored).toBe(winner)
    expect(transitions).toEqual([{ previousStatus: 'SENT', newStatus: winner }])
  })

  it('records the transition once when two concurrent requests move to the same status', async () => {
    const { responses, transitions, stored } = await changeStatusConcurrentlyAfterBothRead([
      'ACCEPTED',
      'ACCEPTED',
    ])

    expect(responses.map((response) => response.status)).toContain(200)
    expect(responses.every((response) => [200, 409].includes(response.status))).toBe(true)
    expect(stored).toBe('ACCEPTED')
    expect(transitions).toEqual([{ previousStatus: 'SENT', newStatus: 'ACCEPTED' }])
  })

  it('requires a real email and converts a lead exactly once under concurrent requests', async () => {
    const lead = await prisma.lead.create({
      data: {
        tenantId,
        responsibleId: agentId,
        name: 'Sem e-mail',
        phone: '11999999999',
        interest: 'Apartamento',
        budget: 'A combinar',
        source: 'WEBSITE',
      },
    })
    const body = { propertyId, proposedValue: 1800.45 }
    expect(
      (
        await convertLead(
          request(agentToken, 'POST', 'leads/' + lead.id + '/convert', body),
          context(lead.id),
        )
      ).status,
    ).toBe(400)
    const email = randomUUID() + '@crm.test'
    const responses = await Promise.all(
      [1, 2].map(() =>
        convertLead(
          request(agentToken, 'POST', 'leads/' + lead.id + '/convert', { ...body, email }),
          context(lead.id),
        ),
      ),
    )
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
    const saved = await prisma.lead.findUniqueOrThrow({
      where: { id: lead.id },
      include: { opportunity: true },
    })
    expect(
      (
        await editLead(
          request(agentToken, 'PATCH', 'leads/' + lead.id, { stage: 'NEW' }),
          context(lead.id),
        )
      ).status,
    ).toBe(409)
    expect(
      (
        await editLead(
          request(agentToken, 'PATCH', 'leads/' + lead.id, { notes: 'Retornar amanhã' }),
          context(lead.id),
        )
      ).status,
    ).toBe(200)
    expect(saved.email).toBe(email)
    expect(await prisma.opportunity.count({ where: { tenantId, interestedEmail: email } })).toBe(1)
    expect(saved.opportunity?.interestedEmail).toBe(email)
    expect(saved.opportunity?.proposedValue.toNumber()).toBe(1800.45)
    expect(
      await prisma.crmAuditEvent.count({ where: { entityId: lead.id, action: 'CONVERTED' } }),
    ).toBe(1)
  })

  it('paginates all authorized results and computes distinct property counts instead of opportunity counts', async () => {
    const contact = await prisma.contact.create({
      data: {
        tenantId,
        name: 'José paginação',
        email: randomUUID() + '@crm.test',
        type: 'RENTER',
      },
    })
    for (let index = 0; index < 7; index++)
      await createOpportunity(
        request(
          ownerToken,
          'POST',
          'opportunities',
          payload({ contactId: contact.id, responsibleId: agentId }),
        ),
      )
    await createOpportunity(
      request(
        ownerToken,
        'POST',
        'opportunities',
        payload({ contactId: contact.id, propertyId: otherPropertyId }),
      ),
    )
    const first = await (
      await listOpportunities(request(ownerToken, 'GET', 'opportunities?contactId=' + contact.id))
    ).json()
    expect(first.opportunities).toHaveLength(5)
    expect(first.pagination).toMatchObject({ pageSize: 5, pageCount: 2, totalCount: 8 })
    const second = await (
      await listOpportunities(
        request(ownerToken, 'GET', 'opportunities?contactId=' + contact.id + '&page=2'),
      )
    ).json()
    expect(second.opportunities).toHaveLength(3)
    expect(
      first.opportunities.some((item: { id: string }) =>
        second.opportunities.some((other: { id: string }) => other.id === item.id),
      ),
    ).toBe(false)
    const agent = await (
      await listOpportunities(request(agentToken, 'GET', 'opportunities?contactId=' + contact.id))
    ).json()
    expect(agent.pagination.totalCount).toBe(7)
    const ownerContacts = await (
      await listContacts(request(ownerToken, 'GET', 'contacts?q=Jose%20paginacao'))
    ).json()
    const agentContacts = await (
      await listContacts(request(agentToken, 'GET', 'contacts?q=Jose%20paginacao'))
    ).json()
    expect(ownerContacts.contacts[0].propertyCount).toBe(2)
    expect(agentContacts.contacts[0].propertyCount).toBe(1)
  })

  it('preserves free-text budgets while ordering and searching beyond page one', async () => {
    const suffix = randomUUID()
    for (let index = 0; index < 6; index++)
      await prisma.lead.create({
        data: {
          tenantId,
          responsibleId: agentId,
          name: 'Busca ' + suffix + ' ' + index,
          phone: '11999999999',
          interest: 'Apartamento',
          budget: index === 5 ? 'Sob consulta' : 'R$ 1.2M',
          source: 'WEBSITE',
        },
      })
    const response = await (
      await listLeads(
        request(
          agentToken,
          'GET',
          'leads?q=' + encodeURIComponent(suffix) + '&sortBy=budget&sortDirection=asc',
        ),
      )
    ).json()
    expect(response.pagination.totalCount).toBe(6)
    expect(response.leads[0].budget).toBe('Sob consulta')
    expect(response.leads[0].responsibleName).toBe('Corretor José')
  })

  it('lists and reads only authorized properties, including unpublished properties', async () => {
    const response = await (await listProperties(request(agentToken, 'GET', 'properties'))).json()
    expect(response.properties.map((item: { id: string }) => item.id)).toEqual([propertyId])
    expect(response.properties[0].publishedAt).toBeNull()
    expect(
      (
        await getProperty(
          request(agentToken, 'GET', 'properties/' + otherPropertyId),
          context(otherPropertyId),
        )
      ).status,
    ).toBe(404)
    expect(
      (
        await getProperty(
          request(ownerToken, 'GET', 'properties/' + foreignPropertyId),
          context(foreignPropertyId),
        )
      ).status,
    ).toBe(404)
  })

  it('preserves creation terms and their text exactly and blocks permanent deletion with a contract', async () => {
    const conditions = ['Pets, mediante vistoria', 'Desconto no primeiro mês\nConferir na entrega']
    const created = await (
      await createOpportunity(
        request(
          ownerToken,
          'POST',
          'opportunities',
          payload({
            contractTermMonths: 30,
            desiredStartDate: '2030-01-01',
            guaranteeType: 'DEPOSIT',
            specialConditions: conditions,
          }),
        ),
      )
    ).json()
    const opportunity = created.opportunity
    expect(opportunity.specialConditions).toEqual(conditions)
    expect(
      await prisma.crmAuditEvent.findFirst({
        where: { entityId: opportunity.id, action: 'CREATED' },
      }),
    ).toMatchObject({ actorUserId: ownerId })
    expect(opportunity.contractTermMonths).toBe(30)
    await prisma.contract.create({
      data: {
        tenantId,
        propertyId: propertyId,
        sourceOpportunityId: opportunity.id,
        code: 'CRM-' + randomUUID(),
        amount: 1800.45,
        dueDay: 5,
        startDate: new Date('2030-01-01'),
        endDate: new Date('2031-01-01'),
        adjustmentIndex: 'IPCA',
        guaranteeType: 'DEPOSIT',
      },
    })
    const deletion = await deleteOpportunity(
      request(ownerToken, 'DELETE', 'opportunities/' + opportunity.id + '?permanent=true'),
      context(opportunity.id),
    )
    expect(deletion.status).toBe(409)
    expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).not.toBeNull()
    expect(
      (
        await deleteOpportunity(
          request(ownerToken, 'DELETE', 'opportunities/' + opportunity.id),
          context(opportunity.id),
        )
      ).status,
    ).toBe(200)
  })
})
