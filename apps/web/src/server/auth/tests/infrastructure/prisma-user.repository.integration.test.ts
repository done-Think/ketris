import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { CnpjAlreadyInUseError } from '../../domain/errors'
import { PrismaUserRepository } from '../../infrastructure/prisma-user.repository'
import { userDeactivationHooks } from '@server/composition/user-deactivation-hooks'

describe('PrismaUserRepository (integration)', () => {
  const repository = new PrismaUserRepository(userDeactivationHooks)
  const tenantSlug = `test-tenant-${randomUUID()}`
  const email = `usuario-${randomUUID()}@ketris.dev`
  let tenantId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant de Teste', slug: tenantSlug },
    })
    tenantId = tenant.id

    await prisma.user.create({
      data: {
        tenantId,
        name: 'Usuário de Teste',
        email,
        passwordHash: 'hash-nao-usado-neste-teste',
        role: 'AGENT',
      },
    })
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('findById finds an existing user by id', async () => {
    const user = await repository.findByEmail(email)
    const found = await repository.findById(user!.id)

    expect(found?.email).toBe(email)
  })

  it('findById returns null when the id does not exist', async () => {
    const found = await repository.findById('id-inexistente')

    expect(found).toBeNull()
  })

  it('finds an existing user by e-mail and maps it to the domain entity', async () => {
    const user = await repository.findByEmail(email)

    expect(user).not.toBeNull()
    expect(user?.email).toBe(email)
    expect(user?.tenantId).toBe(tenantId)
    expect(user?.role).toBe('AGENT')
    expect(user?.active).toBe(true)
    expect(user).toHaveProperty('passwordHash')
  })

  it('returns null when the e-mail does not exist in any tenant', async () => {
    const user = await repository.findByEmail('nao-existe-em-lugar-nenhum@ketris.dev')

    expect(user).toBeNull()
  })

  it('allows the same e-mail in different tenants and requires disambiguation', async () => {
    const outroTenant = await prisma.tenant.create({
      data: { name: 'Outro Tenant', slug: `outro-${randomUUID()}` },
    })

    try {
      const other = await repository.create({
        tenantId: outroTenant.id,
        name: 'Duplicado',
        email,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      })
      expect(other.tenantId).toBe(outroTenant.id)
      expect(await repository.findByEmail(email)).toBeNull()
      expect((await repository.findByEmail(email, tenantId))?.tenantId).toBe(tenantId)
      expect((await repository.findByEmail(email, outroTenant.id))?.id).toBe(other.id)
      await expect(
        repository.create({
          tenantId,
          name: 'Mesmo tenant',
          email,
          passwordHash: 'hash-fake',
          role: 'AGENT',
        }),
      ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_IN_USE' })
    } finally {
      await prisma.tenant.delete({ where: { id: outroTenant.id } })
    }
  })

  it('turns concurrent conflicts on the same e-mail into a 409 business error', async () => {
    const input = {
      tenantId,
      name: 'Concorrente',
      email: `race-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role: 'AGENT' as const,
    }
    const results = await Promise.allSettled([repository.create(input), repository.create(input)])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((result) => result.status === 'rejected')
    expect(rejected?.status === 'rejected' && rejected.reason).toMatchObject({
      code: 'EMAIL_ALREADY_IN_USE',
      status: 409,
    })
    expect(await prisma.user.count({ where: { tenantId, email: input.email } })).toBe(1)
  })

  it('create inserts a new user and returns the mapped domain entity', async () => {
    const newEmail = `criado-${randomUUID()}@ketris.dev`

    const created = await repository.create({
      tenantId,
      name: 'Usuário Criado',
      email: newEmail,
      passwordHash: 'hash-fake',
      role: 'OWNER',
    })

    expect(created.id).toEqual(expect.any(String))
    expect(created.email).toBe(newEmail)
    expect(created.tenantId).toBe(tenantId)
    expect(created.role).toBe('OWNER')
    expect(created.active).toBe(true)

    const persisted = await repository.findByEmail(newEmail)
    expect(persisted?.id).toBe(created.id)
  })

  it('findManyByTenant returns only the users of the given tenant', async () => {
    const outroTenant = await prisma.tenant.create({
      data: { name: 'Outro Tenant Listagem', slug: `outro-list-${randomUUID()}` },
    })

    try {
      const users = await repository.findManyByTenant(tenantId)

      expect(users.length).toBeGreaterThan(0)
      expect(users.every((user) => user.tenantId === tenantId)).toBe(true)

      const usersOutroTenant = await repository.findManyByTenant(outroTenant.id)
      expect(usersOutroTenant).toEqual([])
    } finally {
      await prisma.tenant.delete({ where: { id: outroTenant.id } })
    }
  })

  it('paginates within the tenant and filters pending users before counting and limiting', async () => {
    const another = await prisma.tenant.create({
      data: { name: 'Fora da lista', slug: `outside-${randomUUID()}` },
    })
    try {
      await prisma.user.createMany({
        data: Array.from({ length: 4 }, (_, index) => ({
          tenantId,
          name: `Pendente ${index}`,
          email: `pending-${randomUUID()}@ketris.dev`,
          passwordHash: 'hash-fake',
          role: 'AGENT' as const,
          membershipApprovedAt: null,
        })),
      })
      await prisma.user.create({
        data: {
          tenantId: another.id,
          name: 'Outro tenant',
          email: `outside-${randomUUID()}@ketris.dev`,
          passwordHash: 'hash-fake',
          role: 'AGENT',
          membershipApprovedAt: null,
        },
      })
      const first = await repository.findPageByTenant(tenantId, {
        page: 1,
        pageSize: 2,
        pendingApproval: true,
      })
      const second = await repository.findPageByTenant(tenantId, {
        page: 2,
        pageSize: 2,
        pendingApproval: true,
      })
      expect(first.total).toBeGreaterThanOrEqual(4)
      expect(first.total).toBe(second.total)
      expect(first.users).toHaveLength(2)
      expect(second.users).toHaveLength(2)
      expect(
        [...first.users, ...second.users].every(
          (user) => user.tenantId === tenantId && user.membershipApprovedAt === null,
        ),
      ).toBe(true)
      expect(new Set([...first.users, ...second.users].map((user) => user.id)).size).toBe(4)
    } finally {
      await prisma.tenant.delete({ where: { id: another.id } })
    }
  })

  it('update changes name, e-mail and role and returns the updated entity', async () => {
    const created = await repository.create({
      tenantId,
      name: 'Antes',
      email: `update-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role: 'AGENT',
    })

    const newEmail = `depois-${randomUUID()}@ketris.dev`
    const updated = await repository.update(created.id, {
      name: 'Depois',
      email: newEmail,
      role: 'OWNER',
    })

    expect(updated.name).toBe('Depois')
    expect(updated.email).toBe(newEmail)
    expect(updated.role).toBe('OWNER')
  })

  it('a credential change bumps the version and revokes tokens, respecting the tenant on write', async () => {
    const created = await repository.create({
      tenantId,
      name: 'Credenciais',
      email: `credential-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-atual',
      role: 'AGENT',
    })
    const token = await prisma.refreshToken.create({
      data: {
        userId: created.id,
        tenantId,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60000),
      },
    })
    await expect(
      repository.update(created.id, {
        passwordHash: 'nao-deve-persistir',
        tenantId: 'outro-tenant',
      }),
    ).rejects.toMatchObject({ code: 'P2025' })
    expect((await repository.findById(created.id))?.passwordHash).toBe('hash-atual')
    expect(
      (await prisma.refreshToken.findUniqueOrThrow({ where: { id: token.id } })).revokedAt,
    ).toBeNull()
    const updated = await repository.update(created.id, { passwordHash: 'novo-hash', tenantId })
    expect(updated.sessionVersion).toBe(1)
    expect(
      (await prisma.refreshToken.findUniqueOrThrow({ where: { id: token.id } })).revokedAt,
    ).not.toBeNull()
  })

  it('deactivate sets ativo to false without removing the record', async () => {
    const created = await repository.create({
      tenantId,
      name: 'Para Desativar',
      email: `desativar-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role: 'AGENT',
    })

    const deactivated = await repository.deactivate(created.id)

    expect(deactivated.active).toBe(false)

    const stillThere = await repository.findById(created.id)
    expect(stillThere).not.toBeNull()
    expect(stillThere?.active).toBe(false)
  })

  it('stores the personal CNPJ next to the CPF and refuses the same document twice in the tenant', async () => {
    const [first, second] = await Promise.all(
      ['a', 'b'].map((tag) =>
        prisma.user.create({
          data: {
            tenantId,
            name: `Documento ${tag}`,
            email: `documento-${tag}-${randomUUID()}@ketris.dev`,
            passwordHash: 'hash-nao-usado-neste-teste',
            role: 'AGENT',
          },
        }),
      ),
    )

    const updated = await repository.update(first.id, { tenantId, personalCnpj: '11222333000181' })
    expect(updated).toMatchObject({ cnpj: '11222333000181' })
    await expect(
      repository.update(second.id, { tenantId, personalCnpj: '11222333000181' }),
    ).rejects.toBeInstanceOf(CnpjAlreadyInUseError)

    const swapped = await repository.update(first.id, {
      tenantId,
      cpf: '52998224725',
      personalCnpj: null,
    })
    expect(swapped).toMatchObject({ cpf: '52998224725', cnpj: null })
  })
})
