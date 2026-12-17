import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { POST } from '../../../../opportunities/[id]/respond/route'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'

describe('POST /api/crm/opportunities/[id]/respond (integration)', () => {
  const tokenService = new JoseTokenService()
  let tenantId: string
  let otherTenantId: string
  let actorToken: string
  let propertyId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Imobiliária CRM Respond', slug: `crm-respond-${randomUUID()}` },
    })
    tenantId = tenant.id

    const other = await prisma.tenant.create({
      data: { name: 'Outra Imobiliária', slug: `crm-respond-other-${randomUUID()}` },
    })
    otherTenantId = other.id

    const actor = await prisma.user.create({
      data: {
        tenantId,
        name: 'Admin',
        email: `admin-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    actorToken = await tokenService.sign({
      id: actor.id,
      tenantId: actor.tenantId,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      active: actor.active,
      membershipApprovedAt: actor.membershipApprovedAt,
    })

    const responsible = await prisma.user.create({
      data: {
        tenantId,
        name: 'Corretor',
        email: `corretor-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    const property = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: responsible.id,
        title: 'Imóvel',
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 2000,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    })
    propertyId = property.id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.tenant.delete({ where: { id: otherTenantId } })
    await prisma.$disconnect()
  })

  async function createOpportunity(
    status: 'DRAFT' | 'SENT' | 'IN_NEGOTIATION' | 'ACCEPTED' | 'REJECTED' = 'SENT',
  ) {
    return prisma.opportunity.create({
      data: {
        tenantId,
        propertyId,
        responsibleId: await propertyResponsibleId(prisma, propertyId),
        interestedName: 'Maria',
        interestedEmail: `maria-${randomUUID()}@exemplo.com`,
        proposedValue: 2500,
        status,
      },
    })
  }

  function buildRequest(id: string, body: unknown, token?: string): NextRequest {
    return new NextRequest(`http://localhost/api/crm/opportunities/${id}/respond`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  }

  function context(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  it('ACCEPT moves the opportunity to ACCEPTED and saves the PROPOSAL_ANSWERED activity', async () => {
    const opportunity = await createOpportunity('SENT')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'ACCEPT' }, actorToken),
      context(opportunity.id),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.opportunity.status).toBe('ACCEPTED')
    expect(json.activity.type).toBe('PROPOSAL_ANSWERED')
    expect(json.activity.newStatus).toBe('ACCEPTED')

    const persisted = await prisma.opportunityActivity.findUnique({
      where: { id: json.activity.id },
    })
    expect(persisted).not.toBeNull()
    expect(persisted?.description).toBe('')
    expect(persisted?.systemAction).toBe('ACCEPT')
  })

  it('REJECT with a custom message uses the message as the activity description', async () => {
    const opportunity = await createOpportunity('SENT')

    const response = await POST(
      buildRequest(
        opportunity.id,
        { action: 'REJECT', message: 'Valor abaixo do mínimo aceito.' },
        actorToken,
      ),
      context(opportunity.id),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.opportunity.status).toBe('REJECTED')
    expect(json.activity.description).toBe('Valor abaixo do mínimo aceito.')
  })

  it('REQUEST_INFORMATION moves the opportunity to IN_NEGOTIATION', async () => {
    const opportunity = await createOpportunity('SENT')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'REQUEST_INFORMATION' }, actorToken),
      context(opportunity.id),
    )
    const json = await response.json()

    expect(json.opportunity.status).toBe('IN_NEGOTIATION')
  })

  it.each([
    ['ACEITAR', 'ACCEPT', 'ACCEPTED'],
    ['RECUSAR', 'REJECT', 'REJECTED'],
    ['SOLICITAR_INFORMACOES', 'REQUEST_INFORMATION', 'IN_NEGOTIATION'],
  ])(
    'rejects legacy %s, accepts %s and preserves stored history',
    async (legacy, action, status) => {
      const opportunity = await createOpportunity('IN_NEGOTIATION')
      const historical = await prisma.opportunityActivity.create({
        data: {
          opportunityId: opportunity.id,
          type: 'PROPOSAL_ANSWERED',
          systemAction: 'SOLICITAR_INFORMACOES',
          description: 'Mensagem original: aceitar depois da visita.',
          previousStatus: 'SENT',
          newStatus: 'IN_NEGOTIATION',
        },
      })
      const rejected = await POST(
        buildRequest(opportunity.id, { action: legacy }, actorToken),
        context(opportunity.id),
      )
      expect(rejected.status).toBe(400)
      expect((await rejected.json()).error.code).toBe('VALIDATION_ERROR')
      expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).toMatchObject({
        status: 'IN_NEGOTIATION',
      })
      expect(
        await prisma.opportunityActivity.count({ where: { opportunityId: opportunity.id } }),
      ).toBe(1)
      const response = await POST(
        buildRequest(opportunity.id, { action }, actorToken),
        context(opportunity.id),
      )
      const json = await response.json()
      expect(response.status).toBe(200)
      expect(json.opportunity.status).toBe(status)
      expect(json.activity.systemAction).toBe(action)
      expect(await prisma.opportunityActivity.findUnique({ where: { id: historical.id } })).toEqual(
        historical,
      )
      expect(
        await prisma.opportunityActivity.findUnique({ where: { id: json.activity.id } }),
      ).toMatchObject({ systemAction: action })
    },
  )

  it('returns 409 when answering a draft — it was not sent yet', async () => {
    const opportunity = await createOpportunity('DRAFT')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'ACCEPT' }, actorToken),
      context(opportunity.id),
    )
    const json = await response.json()

    expect(response.status).toBe(409)
    expect(json.error.code).toBe('OPPORTUNITY_NOT_ANSWERABLE')
  })

  it('returns 409 when answering an opportunity that was already accepted', async () => {
    const opportunity = await createOpportunity('ACCEPTED')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'REJECT' }, actorToken),
      context(opportunity.id),
    )

    expect(response.status).toBe(409)
  })

  it.each(['ACCEPT', 'REJECT'])(
    'returns 409 when answering %s on a rejected proposal, without changing the status or recording an activity',
    async (action) => {
      const opportunity = await createOpportunity('REJECTED')

      const response = await POST(
        buildRequest(opportunity.id, { action }, actorToken),
        context(opportunity.id),
      )

      expect(response.status).toBe(409)
      expect((await response.json()).error.code).toBe('INVALID_STATUS_TRANSITION')
      expect(
        (await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).status,
      ).toBe('REJECTED')
      expect(
        await prisma.opportunityActivity.count({ where: { opportunityId: opportunity.id } }),
      ).toBe(0)
    },
  )

  it('requesting information on a rejected proposal reopens the negotiation', async () => {
    const opportunity = await createOpportunity('REJECTED')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'REQUEST_INFORMATION' }, actorToken),
      context(opportunity.id),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.opportunity.status).toBe('IN_NEGOTIATION')
    expect(json.activity).toMatchObject({
      previousStatus: 'REJECTED',
      newStatus: 'IN_NEGOTIATION',
      systemAction: 'REQUEST_INFORMATION',
    })
  })

  it('returns 400 for an invalid action', async () => {
    const opportunity = await createOpportunity('SENT')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'APROVAR' }, actorToken),
      context(opportunity.id),
    )

    expect(response.status).toBe(400)
  })

  it('returns 401 without an Authorization header', async () => {
    const opportunity = await createOpportunity('SENT')

    const response = await POST(
      buildRequest(opportunity.id, { action: 'ACCEPT' }),
      context(opportunity.id),
    )

    expect(response.status).toBe(401)
  })
})
