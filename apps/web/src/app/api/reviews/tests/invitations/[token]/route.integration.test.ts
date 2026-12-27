import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { reviewsContainer } from '@server/reviews/container'
import { HmacReviewInvitationTokens } from '@server/reviews/infrastructure/hmac-review-invitation-tokens'

import { GET, PATCH, POST } from '../../../invitations/[token]/route'

const tokens = new HmacReviewInvitationTokens()
const tenantIds: string[] = []
let tenantId: string
let brokerId: string

const body = (broker: number, agency: number, comment: string | null = 'Muito atencioso.') => ({
  broker: [{ criterion: 'SERVICE', score: broker }],
  agency: [{ criterion: 'SERVICE', score: agency }],
  comment,
})

function call(
  handler: typeof GET,
  token: string,
  method = 'GET',
  payload?: Record<string, unknown>,
) {
  return handler(
    new NextRequest(`http://localhost/api/reviews/invitations/${token}`, {
      method,
      headers: payload ? { 'content-type': 'application/json' } : {},
      body: payload ? JSON.stringify(payload) : undefined,
    }),
    { params: Promise.resolve({ token }) },
  )
}

async function openInvitation(start = new Date(Date.now() - 2 * 60 * 60_000)) {
  const visit = await prisma.agendaEvent.create({
    data: {
      tenantId,
      responsibleId: brokerId,
      title: 'Visita',
      type: 'VISIT',
      status: 'COMPLETED',
      start,
      end: new Date(start.getTime() + 60 * 60_000),
      participantName: 'Lia Souza',
      participantPhone: `(11) 9${randomUUID().replace(/\D/g, '').slice(0, 8)}`,
    },
  })
  const invitation = await reviewsContainer.issueVisitReviewInvitationUseCase.execute({
    tenantId,
    visitId: visit.id,
    brokerId,
    recipientName: 'Lia Souza',
    email: null,
    phone: visit.participantPhone,
    propertyLabel: 'Apto 12',
    visitAt: start,
    actorUserId: brokerId,
  })
  return tokens.issue(invitation!.id).token
}

describe('/api/reviews/invitations/{token} (integration)', () => {
  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Morada Convite', slug: `review-invite-route-${randomUUID()}` },
    })
    tenantId = tenant.id
    tenantIds.push(tenant.id)
    const broker = await prisma.user.create({
      data: {
        tenantId,
        name: 'Rafael Lima',
        email: `review-invite-${randomUUID()}@ketris.dev`,
        passwordHash: 'x',
        role: 'AGENT',
      },
    })
    brokerId = broker.id
  })

  afterAll(async () => {
    vi.useRealTimers()
    for (const id of tenantIds) await prisma.tenant.delete({ where: { id } })
    await prisma.$disconnect()
  })

  it('opens the form without login, never cached, with the broker and the agency names', async () => {
    const token = await openInvitation()

    const response = await call(GET, token)
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(json).toMatchObject({
      state: 'OPEN',
      recipientName: 'Lia Souza',
      propertyLabel: 'Apto 12',
      broker: { name: 'Rafael Lima', reviewScores: null },
      agency: { name: 'Morada Convite', reviewScores: null },
      criteria: { broker: ['SERVICE'], agency: ['SERVICE'] },
    })
    expect(json).not.toHaveProperty('email')
    expect(json).not.toHaveProperty('phone')
  })

  it('saves both scores once, the second tab gets 409 and the edit works within 7 days', async () => {
    const token = await openInvitation()

    const created = await call(POST, token, 'POST', body(5, 4))
    const again = await call(POST, token, 'POST', body(1, 1))
    const edited = await call(PATCH, token, 'PATCH', body(4, 4, null))

    expect(created.status).toBe(201)
    expect(await created.json()).toMatchObject({
      state: 'REVIEWED',
      canEdit: true,
      broker: { reviewScores: [{ criterion: 'SERVICE', score: 5 }] },
    })
    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('REVIEW_ALREADY_EXISTS')
    expect(edited.status).toBe(200)
    expect(await edited.json()).toMatchObject({
      broker: { reviewScores: [{ criterion: 'SERVICE', score: 4 }] },
      comment: null,
    })
  })

  it('a dispute on one of the reviews locks the edit of both and says so', async () => {
    const token = await openInvitation()
    expect((await call(POST, token, 'POST', body(2, 2))).status).toBe(201)
    const broker = await prisma.review.findFirstOrThrow({
      where: { tenantId, subjectType: 'BROKER', invitation: { tokenHash: tokens.hash(token) } },
    })
    await prisma.reviewDispute.create({
      data: {
        tenantId,
        reviewId: broker.id,
        requestedById: brokerId,
        reason: 'FAKE',
        details: 'Não atendi esta pessoa nesta visita.',
      },
    })

    const view = await call(GET, token)
    const edited = await call(PATCH, token, 'PATCH', body(5, 5, 'Mudei de ideia.'))

    expect(await view.json()).toMatchObject({ state: 'REVIEWED', canEdit: false })
    expect(edited.status).toBe(409)
    expect((await edited.json()).error.code).toBe('REVIEW_LOCKED_BY_MODERATION')
    expect(
      await prisma.review.count({
        where: { tenantId, invitationId: broker.invitationId, comment: 'Mudei de ideia.' },
      }),
    ).toBe(0)
  })

  it('answers 404 for an unknown link and 400 for a malformed one', async () => {
    expect((await call(GET, 'x'.repeat(43))).status).toBe(404)
    expect((await call(POST, 'x'.repeat(43), 'POST', body(5, 5))).status).toBe(404)
    expect((await call(GET, 'short')).status).toBe(400)
  })

  it('validates the body: wrong criterion, score out of range and unknown fields', async () => {
    const token = await openInvitation()

    expect((await call(POST, token, 'POST', body(6, 5))).status).toBe(400)
    expect(
      (
        await call(POST, token, 'POST', {
          ...body(5, 5),
          broker: [{ criterion: 'QUALITY', score: 5 }],
        })
      ).status,
    ).toBe(400)
    expect((await call(POST, token, 'POST', { ...body(5, 5), extra: true })).status).toBe(400)
  })

  it('refuses an answer after the invitation expired', async () => {
    const token = await openInvitation()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(Date.now() + 32 * 24 * 60 * 60_000))

    const view = await (await call(GET, token)).json()
    const response = await call(POST, token, 'POST', body(5, 5))
    vi.useRealTimers()

    expect(view.state).toBe('CLOSED')
    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('REVIEW_WINDOW_CLOSED')
  })
})
