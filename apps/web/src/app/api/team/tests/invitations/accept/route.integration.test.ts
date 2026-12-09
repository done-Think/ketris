import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import {
  generateTeamInvitationToken,
  hashTeamInvitationToken,
} from '@server/team/domain/team-invitation-token'
import { runWhileRowIsLocked } from '@server/shared/tests/fixtures/row-lock-barrier'

import { DELETE as cancelInvitation } from '../../../invitations/[id]/route'
import { POST as acceptInvitation } from '../../../invitations/accept/route'

describe('POST /api/team/invitations/accept (edge cases)', () => {
  let tenantId: string
  let ownerToken: string

  function request(url: string, method: string, body?: unknown, token?: string) {
    return new NextRequest(`http://localhost/api${url}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  async function invite() {
    const token = generateTeamInvitationToken()
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Bruna',
        email: `bruna-${randomUUID()}@team.example.test`,
        passwordHash: 'unused',
        role: 'AGENT',
        emailVerifiedAt: null,
      },
    })
    const invitation = await prisma.teamInvitation.create({
      data: {
        tenantId,
        userId: user.id,
        tokenHash: hashTeamInvitationToken(token),
        expiresAt: new Date(Date.now() + 3600_000),
        createdByName: 'Dona',
      },
    })
    return { token, userId: user.id, invitationId: invitation.id }
  }

  function randomCpf() {
    const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
    for (const length of [9, 10]) {
      const sum = digits.reduce((total, digit, index) => total + digit * (length + 1 - index), 0)
      digits.push(((sum * 10) % 11) % 10)
    }
    return digits.join('')
  }

  const accept = (token: string, document: string, extra: Record<string, unknown> = {}) =>
    acceptInvitation(
      request('/team/invitations/accept', 'POST', {
        token,
        password: 'senha-forte-123',
        document,
        ...extra,
      }),
    )

  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({
        data: { name: 'Convites', slug: `team-invitations-${randomUUID()}` },
      })
    ).id
    const owner = await prisma.user.create({
      data: {
        tenantId,
        name: 'Dona',
        email: `dona-${randomUUID()}@team.example.test`,
        passwordHash: 'unused',
        role: 'OWNER',
      },
    })
    ownerToken = await new JoseTokenService().sign({
      id: owner.id,
      tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('accepts only once when two requests arrive together', async () => {
    const { token, userId, invitationId } = await invite()

    const document = randomCpf()
    const statuses = (
      await runWhileRowIsLocked('team_invitations', invitationId, [
        () => accept(token, document),
        () => accept(token, document),
      ])
    ).map((r) => r.status)

    expect(statuses.sort()).toEqual([200, 409])
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    expect(user.sessionVersion).toBe(1)
    expect(await prisma.userAuditEvent.count({ where: { userId, action: 'UPDATED' } })).toBe(1)
  })

  it('keeps the role from the invitation and refuses a role sent in the body', async () => {
    const { token, userId } = await invite()

    const document = randomCpf()
    const response = await accept(token, document, { role: 'OWNER' })

    expect(response.status).toBe(400)
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    expect(user.role).toBe('AGENT')
    expect(user.emailVerifiedAt).toBeNull()
    expect((await accept(token, document)).status).toBe(200)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).role).toBe('AGENT')
  })

  it('does not accept an invitation the owner cancelled', async () => {
    const { token, userId } = await invite()

    const cancelled = await cancelInvitation(
      request(`/team/invitations/${userId}`, 'DELETE', undefined, ownerToken),
      { params: Promise.resolve({ id: userId }) },
    )

    expect(cancelled.status).toBe(204)
    expect((await accept(token, randomCpf())).status).toBe(404)
    expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull()
  })
})
