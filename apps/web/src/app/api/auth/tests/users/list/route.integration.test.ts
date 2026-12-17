import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { authContainer } from '@server/auth/container'
import { toAuthenticatedUser } from '../../../../../../server/auth/application/authenticated-user'
import { prisma } from '@server/db/prisma'
import { GET } from '../../../users/route'

let tenantId: string
let foreignId: string
let token: string
function request(query: string) {
  return new NextRequest(`http://localhost/api/auth/users?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

describe('authenticated user pagination', () => {
  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Paginação Auth', slug: `list-${randomUUID()}` },
    })
    tenantId = tenant.id
    const other = await prisma.tenant.create({
      data: { name: 'Outro tenant', slug: `foreign-${randomUUID()}` },
    })
    foreignId = other.id
    const owner = await authContainer.userRepository.create({
      tenantId,
      name: 'Gestão',
      email: `${randomUUID()}@example.test`,
      passwordHash: 'hash-fake',
      role: 'OWNER',
      emailVerifiedAt: new Date(),
    })
    token = await authContainer.tokenService.sign(toAuthenticatedUser(owner))
    await prisma.user.createMany({
      data: [
        ...Array.from({ length: 3 }, () => ({
          tenantId,
          name: 'Pendente',
          email: `${randomUUID()}@example.test`,
          passwordHash: 'hash-fake',
          role: 'AGENT' as const,
          membershipApprovedAt: null,
        })),
        {
          tenantId: foreignId,
          name: 'Fora do tenant',
          email: `${randomUUID()}@example.test`,
          passwordHash: 'hash-fake',
          role: 'AGENT',
          membershipApprovedAt: null,
        },
      ],
    })
  })
  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, foreignId].filter(Boolean) } } })
  })

  it('filters pending users before paginating and counting without exposing users of another tenant', async () => {
    const first = await GET(request('page=1&pageSize=2&pendingApproval=true'))
    expect(first.status).toBe(200)
    const body = await first.json()
    expect(body.total).toBe(3)
    expect(body.users).toHaveLength(2)
    expect(body.page).toBe(1)
    expect(
      body.users.every(
        (user: { tenantId: string; pendingApproval: boolean }) =>
          user.tenantId === tenantId && user.pendingApproval,
      ),
    ).toBe(true)
    const next = await GET(request('page=2&pageSize=2&pendingApproval=true'))
    const page = await next.json()
    expect(page.total).toBe(3)
    expect(page.users).toHaveLength(1)
    expect(
      new Set([...body.users, ...page.users].map((user: { id: string }) => user.id)).size,
    ).toBe(3)
  })
  it('separates users who have not accepted the team invitation yet', async () => {
    const invite = async (name: string, acceptedAt: Date | null) => {
      const user = await prisma.user.create({
        data: {
          tenantId,
          name,
          email: `${randomUUID()}@example.test`,
          passwordHash: 'hash-fake',
          role: 'AGENT',
          membershipApprovedAt: new Date(),
        },
      })
      await prisma.teamInvitation.create({
        data: {
          tenantId,
          userId: user.id,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 86_400_000),
          acceptedAt,
          createdByName: 'Gestão',
        },
      })
      return user.id
    }
    const waiting = await invite('Convite pendente', null)
    const accepted = await invite('Convite aceito', new Date())

    const ids = async (query: string) =>
      ((await (await GET(request(`pageSize=100&${query}`))).json()).users as { id: string }[]).map(
        (user) => user.id,
      )

    expect(await ids('pendingInvitation=true')).toEqual([waiting])
    const withoutPending = await ids('pendingInvitation=false')
    expect(withoutPending).toContain(accepted)
    expect(withoutPending).not.toContain(waiting)
    expect(await ids('')).toEqual(expect.arrayContaining([waiting, accepted]))
  })

  it.each([
    'page=0',
    'page=1.5',
    'pageSize=101',
    'pendingApproval=unknown',
    'pendingInvitation=unknown',
    'tenantId=foreign',
  ])('rejects the invalid query %s', async (query) => {
    expect((await GET(request(query))).status).toBe(400)
  })
})
