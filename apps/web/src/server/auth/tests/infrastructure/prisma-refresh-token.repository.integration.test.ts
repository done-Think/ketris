import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaRefreshTokenRepository } from '../../infrastructure/prisma-refresh-token.repository'
import { PrismaPasswordResetAccountRepository } from '../../infrastructure/prisma-password-reset-account.repository'

describe('PrismaRefreshTokenRepository (integration)', () => {
  const repository = new PrismaRefreshTokenRepository()
  const tenantSlug = `test-tenant-${randomUUID()}`
  let tenantId: string
  let userId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Refresh Token', slug: tenantSlug },
    })
    tenantId = tenant.id

    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Usuário Refresh Token',
        email: `usuario-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    userId = user.id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('creates and finds a valid refresh token by its hash', async () => {
    const tokenHash = `hash-${randomUUID()}`

    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    })

    const found = await repository.findValidByTokenHash(tokenHash)

    expect(found?.userId).toBe(userId)
    expect(found?.tenantId).toBe(tenantId)
  })

  it('returns null for a hash that does not exist', async () => {
    const found = await repository.findValidByTokenHash('hash-inexistente')

    expect(found).toBeNull()
  })

  it('returns null for an expired token', async () => {
    const tokenHash = `hash-expirado-${randomUUID()}`

    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() - 60_000),
    })

    const found = await repository.findValidByTokenHash(tokenHash)

    expect(found).toBeNull()
  })

  it('returns null for a revoked token', async () => {
    const tokenHash = `hash-revogado-${randomUUID()}`

    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    })

    const beforeRevoke = await repository.findValidByTokenHash(tokenHash)
    await repository.revokeById(beforeRevoke!.id)

    const afterRevoke = await repository.findValidByTokenHash(tokenHash)

    expect(afterRevoke).toBeNull()
  })

  it('consumes a refresh token once across concurrent rotations', async () => {
    const tokenHash = `old-${randomUUID()}`
    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    })
    const previous = (await repository.findValidByTokenHash(tokenHash))!
    const replacements = Array.from({ length: 8 }, () => ({
      userId,
      tenantId,
      tokenHash: `replacement-${randomUUID()}`,
      expiresAt: new Date(Date.now() + 60_000),
    }))

    const results = await Promise.all(
      replacements.map((replacement) =>
        repository.rotate({ expectedSessionVersion: 0, previous, replacement }),
      ),
    )
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(await repository.findValidByTokenHash(tokenHash)).toBeNull()
    expect(
      await prisma.refreshToken.count({
        where: { tokenHash: { in: replacements.map((replacement) => replacement.tokenHash) } },
      }),
    ).toBe(1)
  })

  it('rolls back consumption when creating the replacement fails', async () => {
    const tokenHash = `rollback-old-${randomUUID()}`
    const collisionHash = `collision-${randomUUID()}`
    const expiresAt = new Date(Date.now() + 60_000)
    await repository.create({ userId, tenantId, tokenHash, expiresAt })
    await repository.create({ userId, tenantId, tokenHash: collisionHash, expiresAt })
    const previous = (await repository.findValidByTokenHash(tokenHash))!

    await expect(
      repository.rotate({
        expectedSessionVersion: 0,
        previous,
        replacement: { userId, tenantId, tokenHash: collisionHash, expiresAt },
      }),
    ).rejects.toThrow()
    expect(await repository.findValidByTokenHash(tokenHash)).toEqual(previous)
  })

  it('does not rotate tokens that expired after lookup or belong to another tenant', async () => {
    const tokenHash = `guard-${randomUUID()}`
    const expiresAt = new Date(Date.now() + 60_000)
    await repository.create({ userId, tenantId, tokenHash, expiresAt })
    const previous = (await repository.findValidByTokenHash(tokenHash))!
    const replacement = { userId, tenantId, tokenHash: `new-${randomUUID()}`, expiresAt }

    expect(
      await repository.rotate({
        expectedSessionVersion: 0,
        previous: { ...previous, tenantId: 'foreign-tenant' },
        replacement,
      }),
    ).toBe(false)
    await prisma.refreshToken.update({
      where: { id: previous.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    })
    expect(await repository.rotate({ expectedSessionVersion: 0, previous, replacement })).toBe(
      false,
    )
    expect(await repository.findValidByTokenHash(replacement.tokenHash)).toBeNull()
  })

  it('checks the current account version and active state while holding its lock', async () => {
    const tokenHash = `version-guard-${randomUUID()}`
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    })
    const previous = (await repository.findValidByTokenHash(tokenHash))!
    const replacement = {
      userId,
      tenantId,
      tokenHash: `new-${randomUUID()}`,
      expiresAt: new Date(Date.now() + 60_000),
    }

    try {
      await prisma.user.update({
        where: { id: userId },
        data: { sessionVersion: user.sessionVersion + 1 },
      })
      expect(
        await repository.rotate({
          previous,
          replacement,
          expectedSessionVersion: user.sessionVersion,
        }),
      ).toBe(false)
      expect(await repository.findValidByTokenHash(tokenHash)).toEqual(previous)
      await prisma.user.update({ where: { id: userId }, data: { active: false } })
      expect(
        await repository.rotate({
          previous,
          replacement,
          expectedSessionVersion: user.sessionVersion + 1,
        }),
      ).toBe(false)
      expect(await repository.findValidByTokenHash(replacement.tokenHash)).toBeNull()
    } finally {
      await prisma.user.update({
        where: { id: userId },
        data: { active: user.active, sessionVersion: user.sessionVersion },
      })
    }
  })

  it('serializes refresh and password reset under a user-row barrier so no old-session descendant survives', async () => {
    const tokenHash = `reset-race-${randomUUID()}`
    await repository.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    })
    const previous = (await repository.findValidByTokenHash(tokenHash))!
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    let signalLocked = () => {}
    let releaseLock = () => {}
    const locked = new Promise<void>((resolve) => {
      signalLocked = resolve
    })
    const release = new Promise<void>((resolve) => {
      releaseLock = resolve
    })
    const blocker = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`
      signalLocked()
      await release
    })

    try {
      await locked
      const rotation = repository.rotate({
        previous,
        expectedSessionVersion: user.sessionVersion,
        replacement: {
          userId,
          tenantId,
          tokenHash: `raced-child-${randomUUID()}`,
          expiresAt: new Date(Date.now() + 60_000),
        },
      })
      const reset = new PrismaPasswordResetAccountRepository().resetPassword({
        userId,
        tenantId,
        email: user.email,
        sessionVersion: user.sessionVersion,
        passwordHash: 'new-test-hash',
      })
      releaseLock()
      await blocker
      const [, changed] = await Promise.all([rotation, reset])
      expect(changed).toBe(true)
      expect(await prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(0)
      expect(
        await repository.rotate({
          previous,
          expectedSessionVersion: user.sessionVersion,
          replacement: {
            userId,
            tenantId,
            tokenHash: `stale-child-${randomUUID()}`,
            expiresAt: new Date(Date.now() + 60_000),
          },
        }),
      ).toBe(false)
    } finally {
      releaseLock()
      await blocker
    }
  })

  describe('rotation grace window', () => {
    const expiresAt = () => new Date(Date.now() + 60_000)
    const fresh = () => `grace-${randomUUID()}`
    const sessionVersion = async () =>
      (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).sessionVersion

    async function rotateOnce() {
      const oldHash = fresh()
      const middleHash = fresh()
      await repository.create({ userId, tenantId, tokenHash: oldHash, expiresAt: expiresAt() })
      const previous = (await repository.findValidByTokenHash(oldHash))!
      await repository.rotate({
        expectedSessionVersion: await sessionVersion(),
        previous,
        replacement: { userId, tenantId, tokenHash: middleHash, expiresAt: expiresAt() },
      })
      return { oldHash, middleHash }
    }

    it('lets a just-rotated token be rotated again, revoking the replacement and chaining a new one', async () => {
      const { oldHash, middleHash } = await rotateOnce()
      expect(await repository.findValidByTokenHash(oldHash)).toBeNull()

      const rotated = await repository.findRecentlyRotatedByTokenHash(oldHash, 20)
      expect(rotated?.rotatedTo).toBeDefined()
      const newHash = fresh()
      expect(
        await repository.rotate({
          expectedSessionVersion: await sessionVersion(),
          previous: rotated!,
          replacement: { userId, tenantId, tokenHash: newHash, expiresAt: expiresAt() },
        }),
      ).toBe(true)

      expect(await repository.findValidByTokenHash(middleHash)).toBeNull()
      expect(await repository.findValidByTokenHash(newHash)).not.toBeNull()
    })

    it('does not offer a rotated token after the grace window', async () => {
      const { oldHash } = await rotateOnce()
      await prisma.refreshToken.update({
        where: { tokenHash: oldHash },
        data: { rotatedAt: new Date(Date.now() - 60_000) },
      })
      expect(await repository.findRecentlyRotatedByTokenHash(oldHash, 20)).toBeNull()
    })

    it('does not offer a token revoked by logout as a rotated one', async () => {
      const tokenHash = fresh()
      await repository.create({ userId, tenantId, tokenHash, expiresAt: expiresAt() })
      const stored = (await repository.findValidByTokenHash(tokenHash))!
      await repository.revokeById(stored.id)
      expect(await repository.findRecentlyRotatedByTokenHash(tokenHash, 20)).toBeNull()
    })

    it('refuses grace rotation once the replacement was revoked (logout after rotation)', async () => {
      const { oldHash, middleHash } = await rotateOnce()
      const middle = (await repository.findValidByTokenHash(middleHash))!
      await repository.revokeById(middle.id)
      const rotated = (await repository.findRecentlyRotatedByTokenHash(oldHash, 20))!
      expect(
        await repository.rotate({
          expectedSessionVersion: await sessionVersion(),
          previous: rotated,
          replacement: { userId, tenantId, tokenHash: fresh(), expiresAt: expiresAt() },
        }),
      ).toBe(false)
    })
  })
})
