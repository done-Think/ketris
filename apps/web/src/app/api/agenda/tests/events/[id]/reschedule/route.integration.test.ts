import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { POST } from '../../../../events/[id]/reschedule/route'

describe('/api/agenda/events/{id}/reschedule (integration)', () => {
  const tokenService = new JoseTokenService()
  let tenantId: string
  let actorId: string
  let actorToken: string
  let eventId: string

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2031-10-01T09:00:00.000Z'))

    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Agenda Reschedule', slug: `agenda-reschedule-${randomUUID()}` },
    })
    tenantId = tenant.id

    const actor = await prisma.user.create({
      data: {
        tenantId,
        name: 'Corretor Agenda',
        email: `corretor-agenda-reschedule-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    actorId = actor.id
    actorToken = await tokenService.sign({
      id: actor.id,
      tenantId: actor.tenantId,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      active: actor.active,
      membershipApprovedAt: actor.membershipApprovedAt,
    })

    const event = await prisma.agendaEvent.create({
      data: {
        tenantId,
        responsibleId: actorId,
        createdById: actorId,
        title: 'Visita para reagendar',
        type: 'VISIT',
        freeFormPropertyReference: 'Apto teste',
        status: 'PENDING',
        start: new Date('2031-10-12T13:00:00.000Z'),
        end: new Date('2031-10-12T14:00:00.000Z'),
        participantName: 'Ana',
        participantPhone: '11999990000',
      },
    })
    eventId = event.id

    await prisma.agendaEvent.create({
      data: {
        tenantId,
        responsibleId: actorId,
        createdById: actorId,
        title: 'Outro evento do mesmo responsável',
        freeFormPropertyReference: 'Apto teste 2',
        start: new Date('2031-10-13T13:00:00.000Z'),
        end: new Date('2031-10-13T13:30:00.000Z'),
        participantName: 'Bruno',
        participantPhone: '11988880000',
      },
    })
  })

  afterAll(async () => {
    vi.useRealTimers()
    if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(id: string, body: unknown, token = actorToken): NextRequest {
    return new NextRequest(`http://localhost/api/agenda/events/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
    })
  }

  function context(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  it('reschedules the event and marks it as CONFIRMED', async () => {
    const response = await POST(
      buildRequest(eventId, { start: '2031-10-14T13:00:00.000Z' }),
      context(eventId),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.event.status).toBe('CONFIRMED')
    expect(json.event.start).toBe('2031-10-14T13:00:00.000Z')
    expect(json.event.end).toBe('2031-10-14T14:00:00.000Z')
  })

  it('returns 400 when rescheduling the visit to less than 30 minutes', async () => {
    const response = await POST(
      buildRequest(eventId, { start: '2031-10-15T13:00:00.000Z', durationMinutes: 15 }),
      context(eventId),
    )

    expect(response.status).toBe(400)
  })

  it('returns 409 when rescheduling to a time that overlaps another event of the same responsible user', async () => {
    const response = await POST(
      buildRequest(eventId, { start: '2031-10-13T13:00:00.000Z', durationMinutes: 60 }),
      context(eventId),
    )
    const json = await response.json()

    expect(response.status).toBe(409)
    expect(json.error.code).toBe('CONFLICT')
  })

  it('returns 404 for an event that does not exist', async () => {
    const response = await POST(
      buildRequest('inexistente', { start: '2031-10-16T10:00:00.000Z' }),
      context('inexistente'),
    )

    expect(response.status).toBe(404)
  })

  it('does not count the event itself as a conflict when rescheduling to the same period', async () => {
    const response = await POST(
      buildRequest(eventId, { start: '2031-10-14T13:00:00.000Z', durationMinutes: 60 }),
      context(eventId),
    )

    expect(response.status).toBe(200)
  })
})
