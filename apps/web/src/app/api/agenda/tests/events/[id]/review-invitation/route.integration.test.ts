import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { POST } from '../../../../events/[id]/outcome/route'
import { GET } from '../../../../events/[id]/review-invitation/route'

describe('/api/agenda/events/{id}/review-invitation (integration)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []
  let tenantId: string
  let ownerToken: string
  let agentId: string
  let agentToken: string
  let otherAgentToken: string
  let renterToken: string
  let otherTenantOwnerToken: string

  async function createUser(userTenantId: string, role: 'OWNER' | 'AGENT' | 'RENTER') {
    const user = await prisma.user.create({
      data: {
        tenantId: userTenantId,
        name: `Pessoa ${role}`,
        email: `agenda-invite-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role,
        membershipApprovedAt: role === 'RENTER' ? null : new Date(),
      },
    })
    const token = await tokenService.sign({
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
      membershipApprovedAt: user.membershipApprovedAt,
    })
    return { id: user.id, token }
  }

  async function createTenant(name: string) {
    const tenant = await prisma.tenant.create({
      data: { name, slug: `agenda-invite-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  let phoneSequence = 0

  async function createVisit(internal = false) {
    phoneSequence += 1
    const start = new Date(Date.now() - 3 * 60 * 60_000)
    const event = await prisma.agendaEvent.create({
      data: {
        tenantId,
        responsibleId: agentId,
        createdById: agentId,
        title: 'Visita da Sabrina',
        type: 'VISIT',
        audience: 'ASSIGNED_AGENT',
        internal,
        freeFormPropertyReference: 'Studio de teste',
        start,
        end: new Date(start.getTime() + 60 * 60_000),
        participantName: 'Sabrina',
        participantPhone: `(12) 31412-345${phoneSequence}`,
      },
    })
    return event.id
  }

  function record(id: string, token: string, body: Record<string, unknown>) {
    return POST(
      new NextRequest(`http://localhost/api/agenda/events/${id}/outcome`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  function read(id: string, token?: string) {
    return GET(
      new NextRequest(`http://localhost/api/agenda/events/${id}/review-invitation`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  beforeAll(async () => {
    tenantId = await createTenant('Imobiliária Convite')
    ownerToken = (await createUser(tenantId, 'OWNER')).token
    const agent = await createUser(tenantId, 'AGENT')
    agentId = agent.id
    agentToken = agent.token
    otherAgentToken = (await createUser(tenantId, 'AGENT')).token
    renterToken = (await createUser(tenantId, 'RENTER')).token
    const otherTenantId = await createTenant('Outra imobiliária')
    otherTenantOwnerToken = (await createUser(otherTenantId, 'OWNER')).token
  })

  afterAll(async () => {
    for (const id of tenantIds) await prisma.tenant.delete({ where: { id } })
    await prisma.$disconnect()
  })

  it('marking the visit as completed saves the e-mail and opens the review invitation', async () => {
    const eventId = await createVisit()

    const recorded = await record(eventId, agentToken, {
      outcome: 'COMPLETED',
      visitInterest: 'HIGH',
      participantEmail: ' Sabrina@Cliente.TEST ',
    })
    const response = await read(eventId, agentToken)
    const json = await response.json()

    expect(recorded.status).toBe(200)
    expect((await recorded.json()).event.participantEmail).toBe('sabrina@cliente.test')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(json.invitation).toMatchObject({
      state: 'OPEN',
      maskedEmail: 's•••@cliente.test',
      phone: '(12) 31412-3451',
    })
    expect(json.invitation.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const stored = await prisma.reviewInvitation.findFirstOrThrow({ where: { visitId: eventId } })
    expect(stored).toMatchObject({
      brokerId: agentId,
      propertyLabel: 'Studio de teste',
      createdById: agentId,
    })
  })

  it('without e-mail the invitation is still created for the WhatsApp link', async () => {
    const eventId = await createVisit()

    await record(eventId, agentToken, { outcome: 'COMPLETED', visitInterest: 'LOW' })
    const json = await (await read(eventId, ownerToken)).json()

    expect(json.invitation).toMatchObject({ state: 'OPEN', maskedEmail: null })
  })

  it('does not invite the same phone again for the same broker within 30 days', async () => {
    const first = await createVisit()
    const second = await createVisit()
    await prisma.agendaEvent.update({
      where: { id: second },
      data: { participantPhone: '(12) 31412-3459' },
    })
    await prisma.agendaEvent.update({
      where: { id: first },
      data: { participantPhone: '12 314123459' },
    })

    await record(first, agentToken, { outcome: 'COMPLETED', visitInterest: 'HIGH' })
    await record(second, agentToken, { outcome: 'COMPLETED', visitInterest: 'HIGH' })

    expect((await (await read(first, ownerToken)).json()).invitation).not.toBeNull()
    expect((await (await read(second, ownerToken)).json()).invitation).toBeNull()
  })

  it('correcting the outcome to no-show closes the invitation', async () => {
    const eventId = await createVisit()
    await record(eventId, agentToken, { outcome: 'COMPLETED', visitInterest: 'HIGH' })

    const corrected = await record(eventId, ownerToken, { outcome: 'NO_SHOW' })
    const json = await (await read(eventId, ownerToken)).json()

    expect(corrected.status).toBe(200)
    expect(json.invitation.state).toBe('CLOSED')
  })

  it('an internal visit and a no-show never get an invitation', async () => {
    const internalId = await createVisit(true)
    const noShowId = await createVisit()
    await record(internalId, agentToken, { outcome: 'COMPLETED', visitInterest: 'HIGH' })
    await record(noShowId, agentToken, { outcome: 'NO_SHOW' })

    expect((await (await read(internalId, ownerToken)).json()).invitation).toBeNull()
    expect((await (await read(noShowId, ownerToken)).json()).invitation).toBeNull()
  })

  it('rejects an invalid e-mail with Zod', async () => {
    const eventId = await createVisit()

    const response = await record(eventId, agentToken, {
      outcome: 'COMPLETED',
      visitInterest: 'HIGH',
      participantEmail: 'not-an-email',
    })

    expect(response.status).toBe(400)
  })

  it('another agent, another agency and a renter do not see the link', async () => {
    const eventId = await createVisit()
    await record(eventId, agentToken, { outcome: 'COMPLETED', visitInterest: 'HIGH' })

    expect((await read(eventId, otherAgentToken)).status).toBe(404)
    expect((await read(eventId, otherTenantOwnerToken)).status).toBe(404)
    expect((await read(eventId, renterToken)).status).toBe(403)
    expect((await read(eventId)).status).toBe(401)
  })
})
