import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { authContainer } from '@server/auth/container'
import { prisma } from '@server/db/prisma'
import { SesMailer } from '@server/shared/email/ses-mailer'

import { POST } from '../../blocked-contact/route'

const send = vi.spyOn(SesMailer.prototype, 'send').mockResolvedValue(undefined)

describe('POST /api/auth/blocked-contact (integration)', () => {
  const run = randomUUID()
  const tenantIds: string[] = []
  let blockedUserId: string
  let unblockedUserId: string
  let unblockedTenantId: string

  async function createBlockedOwner(label: string) {
    const tenant = await prisma.tenant.create({
      data: { name: `Bloqueada ${label}`, slug: `blocked-${label}-${run}`, status: 'BLOCKED' },
    })
    tenantIds.push(tenant.id)
    const user = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Dono ${label}`,
        email: `blocked-${label}-${run}@example.test`,
        passwordHash: 'unused',
        role: 'OWNER',
      },
    })
    return { tenantId: tenant.id, userId: user.id }
  }

  beforeAll(async () => {
    vi.stubEnv('SUPPORT_EMAIL', 'contact@donethink.com')
    blockedUserId = (await createBlockedOwner('limit')).userId
    const unblocked = await createBlockedOwner('unblocked')
    unblockedUserId = unblocked.userId
    unblockedTenantId = unblocked.tenantId
  })

  beforeEach(() => {
    send.mockClear()
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  function buildRequest(body: unknown): NextRequest {
    return new NextRequest('http://localhost/api/auth/blocked-contact', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  async function contactBody(userId: string) {
    return {
      contactToken: await authContainer.blockedContactTokenService.issue(userId),
      subject: 'Conta bloqueada',
      message: 'Gostaria de entender o motivo.',
    }
  }

  it('accepts one message and refuses the second within 24 hours', async () => {
    const first = await POST(buildRequest(await contactBody(blockedUserId)))

    expect(first.status).toBe(202)
    expect(await first.json()).toEqual({ sent: true })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'contact@donethink.com',
        replyTo: `blocked-limit-${run}@example.test`,
        subject: `[Conta bloqueada] blocked-limit-${run} - Conta bloqueada`,
      }),
    )

    const second = await POST(buildRequest(await contactBody(blockedUserId)))

    expect(second.status).toBe(429)
    expect((await second.json()).error.code).toBe('BLOCKED_CONTACT_LIMIT_REACHED')
    expect(Number(second.headers.get('Retry-After'))).toBeGreaterThan(23 * 60 * 60)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('refuses an invalid token', async () => {
    const response = await POST(
      buildRequest({ contactToken: 'invalid', subject: 'Oi', message: 'Mensagem' }),
    )

    expect(response.status).toBe(401)
    expect((await response.json()).error.code).toBe('BLOCKED_CONTACT_TOKEN_INVALID')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses a token of an account the admin unblocked', async () => {
    const body = await contactBody(unblockedUserId)
    await prisma.tenant.update({ where: { id: unblockedTenantId }, data: { status: 'ACTIVE' } })

    const response = await POST(buildRequest(body))

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('ACCOUNT_NOT_BLOCKED')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses an empty message', async () => {
    const response = await POST(
      buildRequest({ ...(await contactBody(blockedUserId)), message: '   ' }),
    )

    expect(response.status).toBe(400)
  })
})
