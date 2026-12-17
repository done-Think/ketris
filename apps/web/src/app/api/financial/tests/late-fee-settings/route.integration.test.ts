import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { GET, PUT } from '../../late-fee-settings/route'

type Role = 'OWNER' | 'AGENT' | 'RENTER' | 'PROPERTY_OWNER'

const tokenService = new JoseTokenService()
const tenantIds: string[] = []
const tokens = {} as Record<Role | 'otherOwner', string>
let tenantId: string
let ownerId: string

async function createUser(tenant: string, role: Role) {
  const user = await prisma.user.create({
    data: {
      tenantId: tenant,
      name: `Usuário ${role}`,
      email: `late-fee-${role.toLowerCase()}-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role,
    },
  })
  return { user, token: await tokenService.sign(user) }
}

function request(token: string, method = 'GET', body?: unknown) {
  return new NextRequest('http://localhost/api/financial/late-fee-settings', {
    method,
    headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

beforeAll(async () => {
  for (const name of ['Encargos', 'Outra conta']) {
    const tenant = await prisma.tenant.create({
      data: { name, slug: `late-fee-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
  }
  tenantId = tenantIds[0]
  for (const role of ['OWNER', 'AGENT', 'RENTER', 'PROPERTY_OWNER'] as const) {
    const created = await createUser(tenantId, role)
    tokens[role] = created.token
    if (role === 'OWNER') ownerId = created.user.id
  }
  tokens.otherOwner = (await createUser(tenantIds[1], 'OWNER')).token
})

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
  await prisma.$disconnect()
})

describe('/api/financial/late-fee-settings (integração)', () => {
  it('devolve 0 e 0 sem data enquanto a conta não definiu o padrão', async () => {
    const response = await GET(request(tokens.OWNER))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      lateFeeRate: 0,
      monthlyInterestRate: 0,
      updatedAt: null,
    })
  })

  it('o OWNER salva, o AGENT lê e o autor fica registrado', async () => {
    const saved = await PUT(
      request(tokens.OWNER, 'PUT', { lateFeeRate: 2.5, monthlyInterestRate: 1 }),
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ lateFeeRate: 2.5, monthlyInterestRate: 1 })

    const read = await GET(request(tokens.AGENT))
    expect(read.status).toBe(200)
    expect(await read.json()).toMatchObject({ lateFeeRate: 2.5, monthlyInterestRate: 1 })

    const row = await prisma.agencyLateFeeSettings.findUniqueOrThrow({ where: { tenantId } })
    expect(row.updatedById).toBe(ownerId)
  })

  it('salvar de novo troca os valores sem criar outra linha', async () => {
    const response = await PUT(
      request(tokens.OWNER, 'PUT', { lateFeeRate: 10, monthlyInterestRate: 0 }),
    )

    expect(response.status).toBe(200)
    expect(await prisma.agencyLateFeeSettings.count({ where: { tenantId } })).toBe(1)
    expect(await (await GET(request(tokens.OWNER))).json()).toMatchObject({
      lateFeeRate: 10,
      monthlyInterestRate: 0,
    })
  })

  it('o padrão de uma conta não vale para outra', async () => {
    const response = await GET(request(tokens.otherOwner))

    expect(await response.json()).toMatchObject({ lateFeeRate: 0, monthlyInterestRate: 0 })
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)('%s não altera (403)', async (role) => {
    const response = await PUT(
      request(tokens[role], 'PUT', { lateFeeRate: 1, monthlyInterestRate: 1 }),
    )

    expect(response.status).toBe(403)
    expect(
      await prisma.agencyLateFeeSettings.findUniqueOrThrow({ where: { tenantId } }),
    ).toMatchObject({ updatedById: ownerId })
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('%s não consulta (403)', async (role) => {
    expect((await GET(request(tokens[role]))).status).toBe(403)
  })

  it.each([
    { lateFeeRate: 20.01, monthlyInterestRate: 1 },
    { lateFeeRate: 2, monthlyInterestRate: 10.5 },
    { lateFeeRate: 2.555, monthlyInterestRate: 1 },
    { lateFeeRate: 2 },
  ])('recusa %o com 400', async (body) => {
    expect((await PUT(request(tokens.OWNER, 'PUT', body))).status).toBe(400)
  })

  it('o banco recusa valor fora da faixa mesmo sem passar pela API', async () => {
    await expect(
      prisma.agencyLateFeeSettings.update({ where: { tenantId }, data: { lateFeeRate: 25 } }),
    ).rejects.toThrow()
  })

  it('retorna 401 sem token', async () => {
    const response = await GET(new NextRequest('http://localhost/api/financial/late-fee-settings'))

    expect(response.status).toBe(401)
  })
})
