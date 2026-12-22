import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { GET, PATCH, POST } from '../../tickets/[id]/review/route'
import { setupMaintenanceIntegration } from '../fixtures/maintenance-api'

const agencyScores = [
  { criterion: 'QUALITY', score: 5 },
  { criterion: 'DEADLINE', score: 4 },
  { criterion: 'PRICE', score: 3 },
]
const renterScores = [
  { criterion: 'SERVICE', score: 5 },
  { criterion: 'RESOLUTION', score: 4 },
]
const day = 24 * 60 * 60 * 1000

describe('/api/maintenance/tickets/{id}/review (database integration)', () => {
  const env = setupMaintenanceIntegration()
  const { request, context, create } = env

  function call(handler: typeof POST, id: string, method: string, token: string, body?: unknown) {
    return handler(request(`tickets/${id}/review`, method, token, body), context(id))
  }

  const read = (id: string, token: string) => call(GET, id, 'GET', token)
  const rate = (id: string, token: string, body: unknown) => call(POST, id, 'POST', token, body)
  const edit = (id: string, token: string, body: unknown) => call(PATCH, id, 'PATCH', token, body)

  async function errorCode(response: Response) {
    return (await response.json()).error.code as string
  }

  async function completedTicket({
    resolvedAt = new Date(),
    withProvider = true,
  }: { resolvedAt?: Date; withProvider?: boolean } = {}) {
    const id = await create()
    const provider = await prisma.maintenanceProvider.create({
      data: {
        tenantId: env.fixture.tenant.id,
        name: 'Hidro Fácil',
        fingerprint: randomUUID(),
      },
    })
    await prisma.maintenanceTicket.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolvedAt,
        providerName: provider.name,
        providerId: withProvider ? provider.id : null,
      },
    })
    return { id, providerId: provider.id }
  }

  async function newAgencyManager() {
    const user = await prisma.user.create({
      data: {
        tenantId: env.fixture.tenant.id,
        name: 'Second manager',
        email: `${randomUUID()}@maintenance.test`,
        passwordHash: 'test-hash',
        role: 'OWNER',
      },
    })
    return new JoseTokenService().sign(user)
  }

  it('lets the agency manager and the renter rate the provider once each, then edit', async () => {
    const { id, providerId } = await completedTicket()
    const { admin, renter } = env.fixture

    const before = await read(id, admin.token)
    expect(before.status).toBe(200)
    expect(await before.json()).toMatchObject({
      criteria: ['QUALITY', 'DEADLINE', 'PRICE'],
      reviewableUntil: expect.any(String),
      canReview: true,
      review: null,
    })

    const created = await rate(id, admin.token, { scores: agencyScores, comment: ' Bom serviço ' })
    expect(created.status).toBe(201)
    expect((await created.json()).review).toMatchObject({
      subject: { type: 'MAINTENANCE_PROVIDER', id: providerId },
      source: { type: 'MAINTENANCE_TICKET', id },
      score: 4,
      comment: 'Bom serviço',
      editableUntil: expect.any(String),
    })

    const renterView = await read(id, renter.token)
    expect(await renterView.json()).toMatchObject({
      criteria: ['SERVICE', 'RESOLUTION'],
      canReview: true,
      review: null,
    })
    expect((await rate(id, renter.token, { scores: renterScores })).status).toBe(201)

    const again = await rate(id, admin.token, { scores: agencyScores })
    expect(again.status).toBe(409)
    expect(await errorCode(again)).toBe('REVIEW_ALREADY_EXISTS')

    const edited = await edit(id, admin.token, {
      scores: agencyScores.map((entry) => ({ ...entry, score: 2 })),
      comment: null,
    })
    expect(edited.status).toBe(200)
    expect((await edited.json()).review).toMatchObject({ score: 2, comment: null })
    expect(await (await read(id, admin.token)).json()).toMatchObject({
      canReview: false,
      review: { score: 2 },
    })
    expect(
      await prisma.review.count({ where: { sourceMaintenanceTicketId: id, deletedAt: null } }),
    ).toBe(2)
  })

  it('answers the same 404 as a missing ticket to people outside the ticket', async () => {
    const { id } = await completedTicket()
    const formerRenter = await env.anotherContract(env.fixture.property.id, 'CLOSED')
    for (const token of [
      env.fixture.unrelated.token,
      env.other.admin.token,
      formerRenter.renterToken,
    ]) {
      for (const response of [
        await read(id, token),
        await rate(id, token, { scores: renterScores }),
        await edit(id, token, { scores: renterScores }),
      ]) {
        expect(response.status).toBe(404)
        expect(await errorCode(response)).toBe('MAINTENANCE_TICKET_NOT_FOUND')
      }
    }
    expect((await read('missing-ticket', env.fixture.admin.token)).status).toBe(404)
    expect(await prisma.review.count({ where: { sourceMaintenanceTicketId: id } })).toBe(0)
  })

  it('shows nothing to rate to the broker and the property owner and refuses their ratings', async () => {
    const { id } = await completedTicket()
    for (const token of [env.fixture.agent.token, env.fixture.owner.token]) {
      expect(await (await read(id, token)).json()).toEqual({
        criteria: [],
        reviewableUntil: null,
        canReview: false,
        review: null,
      })
      const response = await rate(id, token, { scores: agencyScores })
      expect(response.status).toBe(403)
      expect(await errorCode(response)).toBe('REVIEW_NOT_ELIGIBLE')
    }
  })

  it('refuses rating before completion, without a registered provider and after 30 days', async () => {
    const open = await create()
    const notCompleted = await rate(open, env.fixture.renter.token, { scores: renterScores })
    expect(notCompleted.status).toBe(403)
    expect(await errorCode(notCompleted)).toBe('REVIEW_NOT_ELIGIBLE')
    expect(await (await read(open, env.fixture.renter.token)).json()).toMatchObject({
      canReview: false,
      reviewableUntil: null,
    })

    const typedProvider = await completedTicket({ withProvider: false })
    expect(
      (await rate(typedProvider.id, env.fixture.admin.token, { scores: agencyScores })).status,
    ).toBe(403)

    const late = await completedTicket({ resolvedAt: new Date(Date.now() - 32 * day) })
    const closed = await rate(late.id, env.fixture.admin.token, { scores: agencyScores })
    expect(closed.status).toBe(409)
    expect(await errorCode(closed)).toBe('REVIEW_WINDOW_CLOSED')
    expect(await (await read(late.id, env.fixture.admin.token)).json()).toMatchObject({
      canReview: false,
      reviewableUntil: expect.any(String),
    })
  })

  it('refuses criteria from another role, invalid scores and malformed requests', async () => {
    const { id } = await completedTicket()
    const mismatch = await rate(id, env.fixture.admin.token, { scores: renterScores })
    expect(mismatch.status).toBe(400)
    expect(await errorCode(mismatch)).toBe('REVIEW_CRITERIA_MISMATCH')

    for (const body of [
      { scores: [{ criterion: 'QUALITY', score: 6 }] },
      { scores: [{ criterion: 'QUALITY', score: 4.5 }] },
      { scores: [{ criterion: 'SPEED', score: 4 }] },
      { scores: [] },
      { scores: agencyScores, comment: 'x'.repeat(1001) },
      { scores: agencyScores, authorUserId: env.fixture.renter.id },
    ])
      expect((await rate(id, env.fixture.admin.token, body)).status).toBe(400)
    expect((await rate(' ', env.fixture.admin.token, { scores: agencyScores })).status).toBe(400)
    expect(
      (
        await rate(id, env.fixture.admin.token, {
          scores: agencyScores,
          comment: '😀'.repeat(1000),
        })
      ).status,
    ).toBe(201)
  })

  it('keeps one of two simultaneous ratings from the same person', async () => {
    const { id } = await completedTicket()
    const responses = await Promise.all([
      rate(id, env.fixture.renter.token, { scores: renterScores }),
      rate(id, env.fixture.renter.token, { scores: renterScores }),
    ])
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409])
    expect(await prisma.review.count({ where: { sourceMaintenanceTicketId: id } })).toBe(1)
  })

  it('edits only an existing review of the same person and within 7 days', async () => {
    const { id } = await completedTicket()
    const missing = await edit(id, env.fixture.renter.token, { scores: renterScores })
    expect(missing.status).toBe(404)
    expect(await errorCode(missing)).toBe('REVIEW_NOT_FOUND')

    expect((await rate(id, env.fixture.renter.token, { scores: renterScores })).status).toBe(201)
    expect((await edit(id, env.fixture.admin.token, { scores: agencyScores })).status).toBe(404)

    await prisma.review.updateMany({
      where: { sourceMaintenanceTicketId: id },
      data: { createdAt: new Date(Date.now() - 9 * day) },
    })
    const late = await edit(id, env.fixture.renter.token, { scores: renterScores })
    expect(late.status).toBe(409)
    expect(await errorCode(late)).toBe('REVIEW_EDIT_WINDOW_CLOSED')
  })

  it('stops a person after 20 rating attempts in an hour', async () => {
    const token = await newAgencyManager()
    const open = await create()
    for (let attempt = 0; attempt < 20; attempt++)
      expect((await rate(open, token, { scores: agencyScores })).status).toBe(403)

    const blocked = await rate(open, token, { scores: agencyScores })
    expect(blocked.status).toBe(429)
    expect(await errorCode(blocked)).toBe('RATE_LIMIT_EXCEEDED')
  })
})
