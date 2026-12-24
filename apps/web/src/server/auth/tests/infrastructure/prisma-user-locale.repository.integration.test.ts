import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaUserLocaleRepository } from '../../infrastructure/prisma-user-locale.repository'

describe('PrismaUserLocaleRepository (integration)', () => {
  const repository = new PrismaUserLocaleRepository()
  let tenantId: string
  let userId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant de Teste', slug: `user-locale-${randomUUID()}` },
    })
    tenantId = tenant.id
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: 'Usuário',
        email: `locale-${randomUUID()}@ketris.dev`,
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

  it('stores the locale and replaces it when the user changes language', async () => {
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).locale).toBeNull()

    await repository.saveLocale(userId, 'en-US')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).locale).toBe('en-US')

    await repository.saveLocale(userId, 'es-ES')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).locale).toBe('es-ES')
  })

  it('does not touch the row when the locale is the same', async () => {
    await repository.saveLocale(userId, 'pt-BR')
    const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } })

    await repository.saveLocale(userId, 'pt-BR')

    const after = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    expect(after.updatedAt).toEqual(before.updatedAt)
  })
})
