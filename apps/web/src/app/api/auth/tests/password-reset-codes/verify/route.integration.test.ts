import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { hashPasswordResetCode } from '@server/auth/domain/password-reset-code'
import { JosePasswordResetTokenService } from '@server/auth/infrastructure/jose-password-reset-token.service'

import { POST as verifyCode } from '../../../password-reset-codes/verify/route'
import { POST as resetPassword } from '../../../reset-password/route'

describe('POST /api/auth/password-reset-codes/verify (integration)', () => {
  const tenantSlug = `test-tenant-${randomUUID()}`
  const email = `verify-code-${randomUUID()}@ketris.dev`
  const validCode = '654321'
  let tenantId: string
  let userId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Verify Code', slug: tenantSlug },
    })
    tenantId = tenant.id

    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Verifica Código',
        email,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    userId = user.id
  })

  afterAll(async () => {
    await prisma.emailOwnershipCode.deleteMany({ where: { email } })
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(body: unknown): NextRequest {
    return new NextRequest('http://localhost/api/auth/password-reset-codes/verify', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  async function seedActiveCode(overrides?: { attempts?: number; expiresAt?: Date }) {
    await prisma.emailOwnershipCode.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: new Date() },
    })

    return prisma.emailOwnershipCode.create({
      data: {
        email,
        codeHash: hashPasswordResetCode(validCode),
        attempts: overrides?.attempts ?? 0,
        expiresAt: overrides?.expiresAt ?? new Date(Date.now() + 10 * 60_000),
      },
    })
  }

  it('returns a valid resetToken when the code matches, and that token works on reset-password', async () => {
    await seedActiveCode()

    const response = await verifyCode(buildRequest({ email, code: validCode }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(typeof json.resetToken).toBe('string')

    const passwordResetTokenService = new JosePasswordResetTokenService()
    const userIdFromToken = await passwordResetTokenService.verify(json.resetToken)
    expect(userIdFromToken).toEqual({ userId, sessionVersion: 0 })

    const resetResponse = await resetPassword(
      new NextRequest('http://localhost/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: 'senha-pos-codigo-123',
          resetToken: json.resetToken,
        }),
      }),
    )
    expect(resetResponse.status).toBe(204)
  })

  it('returns 401 and increments the attempts when the code is wrong', async () => {
    const code = await seedActiveCode()

    const response = await verifyCode(buildRequest({ email, code: '000000' }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_RESET_CODE')

    const updated = await prisma.emailOwnershipCode.findUniqueOrThrow({ where: { id: code.id } })
    expect(updated.attempts).toBe(1)
  })

  it('returns 401 when the code has already expired', async () => {
    await seedActiveCode({ expiresAt: new Date(Date.now() - 60_000) })

    const response = await verifyCode(buildRequest({ email, code: validCode }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_RESET_CODE')
  })

  it('returns 401 when the attempts are already exhausted, even with the right code', async () => {
    await seedActiveCode({ attempts: 5 })

    const response = await verifyCode(buildRequest({ email, code: validCode }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_RESET_CODE')
  })

  it('returns 401 for an e-mail that does not exist (anti-enumeration)', async () => {
    const response = await verifyCode(
      buildRequest({ email: 'nao-existe@ketris.dev', code: validCode }),
    )
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_RESET_CODE')
  })

  it('returns 400 when the code does not have 6 digits', async () => {
    const response = await verifyCode(buildRequest({ email, code: '123' }))
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('VALIDATION_ERROR')
  })
  it('proves mailbox ownership before listing duplicate accounts and resets only the selected account', async () => {
    const other = await prisma.tenant.create({
      data: { name: 'Other verified account', slug: `other-${randomUUID()}` },
    })
    const second = await prisma.user.create({
      data: {
        tenantId: other.id,
        name: 'Same mailbox',
        email,
        passwordHash: 'original-second-hash',
        role: 'OWNER',
        emailVerifiedAt: null,
      },
    })
    try {
      await seedActiveCode()
      const invalid = await verifyCode(buildRequest({ email, code: '000000' }))
      expect(invalid.status).toBe(401)
      expect(await invalid.json()).not.toHaveProperty('tenants')
      const selection = await verifyCode(buildRequest({ email, code: validCode }))
      const options = await selection.json()
      expect(options.outcome).toBe('SELECT_TENANT')
      expect(options.tenants).toHaveLength(2)
      expect(options).not.toHaveProperty('resetToken')
      const active = await prisma.emailOwnershipCode.count({ where: { email, consumedAt: null } })
      expect(active).toBe(1)
      const original = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
      const response = await verifyCode(
        buildRequest({ email, code: validCode, tenantId: other.id }),
      )
      const { resetToken } = await response.json()
      const reset = await resetPassword(
        new NextRequest('http://localhost/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password: 'new-selected-password',
            resetToken,
            tenantId: other.id,
          }),
        }),
      )
      expect(reset.status).toBe(204)
      expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash).toBe(
        original.passwordHash,
      )
      const updated = await prisma.user.findUniqueOrThrow({ where: { id: second.id } })
      expect(updated.passwordHash).not.toBe('original-second-hash')
      expect(updated.emailVerifiedAt).toBeNull()
      const replay = await verifyCode(buildRequest({ email, code: validCode, tenantId: other.id }))
      expect(replay.status).toBe(401)
    } finally {
      await prisma.tenant.delete({ where: { id: other.id } })
    }
  })
})
