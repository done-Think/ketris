import { randomUUID } from 'node:crypto'

import dayjs from 'dayjs'
import { NextRequest } from 'next/server'
import { afterAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { POST } from '../../onboarding/dismiss/route'
import { GET } from '../../onboarding/route'

type TenantAccountType = 'AGENCY' | 'BROKER' | 'INDIVIDUAL'
type Role = 'OWNER' | 'AGENT' | 'RENTER'

const tokenService = new JoseTokenService()
const createdTenantIds: string[] = []

async function createTenant(accountType: TenantAccountType = 'AGENCY') {
  const tenant = await prisma.tenant.create({
    data: { name: `Onboarding ${randomUUID()}`, slug: `onboarding-${randomUUID()}`, accountType },
  })
  createdTenantIds.push(tenant.id)

  return tenant.id
}

async function createUser(
  tenantId: string,
  role: Role,
  overrides: { active?: boolean; membershipApprovedAt?: Date | null } = {},
) {
  return prisma.user.create({
    data: {
      tenantId,
      name: `Usuário ${role} ${randomUUID()}`,
      email: `${role.toLowerCase()}-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role,
      ...overrides,
    },
  })
}

async function tokenFor(user: Awaited<ReturnType<typeof createUser>>) {
  return tokenService.sign({
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    membershipApprovedAt: user.membershipApprovedAt,
  })
}

async function createOwner(accountType: TenantAccountType = 'AGENCY') {
  const tenantId = await createTenant(accountType)
  const owner = await createUser(tenantId, 'OWNER')

  return { tenantId, owner, token: await tokenFor(owner) }
}

async function createProperty(tenantId: string, responsibleId: string) {
  return prisma.property.create({
    data: {
      tenantId,
      responsibleId,
      title: 'Apartamento Centro',
      purpose: 'RENT',
      type: 'APARTMENT',
      price: 2500,
      status: 'DRAFT',
    },
  })
}

async function createContract(
  tenantId: string,
  responsibleId: string,
  status: 'DRAFT' | 'CANCELED',
) {
  const property = await createProperty(tenantId, responsibleId)
  const opportunity = await prisma.opportunity.create({
    data: {
      tenantId,
      propertyId: property.id,
      responsibleId,
      interestedName: 'Mariana Souza',
      interestedEmail: `mariana-${randomUUID()}@example.com`,
      proposedValue: 2500,
      status: 'ACCEPTED',
    },
  })

  return prisma.contract.create({
    data: {
      tenantId,
      propertyId: property.id,
      sourceOpportunityId: opportunity.id,
      code: `CTR-${randomUUID()}`,
      amount: 2500,
      dueDay: 5,
      startDate: dayjs().startOf('day').toDate(),
      endDate: dayjs().startOf('day').add(1, 'year').toDate(),
      adjustmentIndex: 'IGPM',
      guaranteeType: 'DEPOSIT',
      status,
    },
  })
}

function request(method: 'GET' | 'POST', path: string, token?: string) {
  return new NextRequest(`http://localhost/api/agency-dashboard/${path}`, {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  })
}

async function getOnboarding(token?: string) {
  return GET(request('GET', 'onboarding', token))
}

async function dismiss(token?: string) {
  return POST(request('POST', 'onboarding/dismiss', token))
}

async function completedKeys(token: string) {
  const json = await (await getOnboarding(token)).json()

  return json.steps
    .filter((step: { completed: boolean }) => step.completed)
    .map((step: { key: string }) => step.key)
}

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } })
  await prisma.$disconnect()
})

describe('GET /api/agency-dashboard/onboarding (integração)', () => {
  it('responde 401 sem token', async () => {
    expect((await getOnboarding()).status).toBe(401)
  })

  it('mostra os quatro passos pendentes e não dispensados para uma imobiliária nova', async () => {
    const { token } = await createOwner()

    const response = await getOnboarding(token)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      steps: [
        { key: 'PUBLISH_PROFILE', completed: false },
        { key: 'INVITE_TEAM', completed: false },
        { key: 'ADD_PROPERTY', completed: false },
        { key: 'CREATE_CONTRACT', completed: false },
      ],
      dismissed: false,
    })
  })

  it.each(['AGENT', 'RENTER'] as const)('responde 403 para %s da imobiliária', async (role) => {
    const { tenantId } = await createOwner()
    const user = await createUser(tenantId, role)

    const response = await getOnboarding(await tokenFor(user))

    expect(response.status).toBe(403)
    expect((await response.json()).error.code).toBe('FORBIDDEN')
  })

  it.each(['BROKER', 'INDIVIDUAL'] as const)(
    'responde 403 para o dono de uma conta %s',
    async (accountType) => {
      const { token } = await createOwner(accountType)

      expect((await getOnboarding(token)).status).toBe(403)
    },
  )

  it('marca o perfil só quando ele está publicado', async () => {
    const { tenantId, token } = await createOwner()
    await prisma.agencyPublicProfile.create({
      data: { tenantId, displayName: 'Imobiliária Rascunho', status: 'DRAFT' },
    })
    expect(await completedKeys(token)).toEqual([])

    await prisma.agencyPublicProfile.update({
      where: { tenantId },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    })

    expect(await completedKeys(token)).toEqual(['PUBLISH_PROFILE'])
  })

  it('não conta corretor desativado nem pedido de entrada ainda não aprovado', async () => {
    const { tenantId, token } = await createOwner()
    await createUser(tenantId, 'AGENT', { active: false })
    await createUser(tenantId, 'AGENT', { membershipApprovedAt: null })

    expect(await completedKeys(token)).toEqual([])
  })

  it('conta o corretor convidado mesmo antes de ele aceitar o convite', async () => {
    const { tenantId, owner, token } = await createOwner()
    const invited = await createUser(tenantId, 'AGENT', { membershipApprovedAt: null })
    await prisma.teamInvitation.create({
      data: {
        tenantId,
        userId: invited.id,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdById: owner.id,
        createdByName: owner.name,
      },
    })

    expect(await completedKeys(token)).toEqual(['INVITE_TEAM'])
  })

  it('conta imóvel em rascunho e contrato em rascunho, mas não contrato cancelado', async () => {
    const { tenantId, owner, token } = await createOwner()
    await createContract(tenantId, owner.id, 'CANCELED')
    expect(await completedKeys(token)).toEqual(['ADD_PROPERTY'])

    await createContract(tenantId, owner.id, 'DRAFT')

    expect(await completedKeys(token)).toEqual(['ADD_PROPERTY', 'CREATE_CONTRACT'])
  })

  it('não mistura os dados de outra imobiliária', async () => {
    const { token } = await createOwner()
    const other = await createOwner()
    await createUser(other.tenantId, 'AGENT')
    await createContract(other.tenantId, other.owner.id, 'DRAFT')
    await prisma.agencyPublicProfile.create({
      data: { tenantId: other.tenantId, displayName: 'Outra', status: 'PUBLISHED' },
    })
    await dismiss(other.token)

    const json = await (await getOnboarding(token)).json()

    expect(json.dismissed).toBe(false)
    expect(json.steps.every((step: { completed: boolean }) => !step.completed)).toBe(true)
  })
})

describe('POST /api/agency-dashboard/onboarding/dismiss (integração)', () => {
  it('responde 401 sem token', async () => {
    expect((await dismiss()).status).toBe(401)
  })

  it('dispensa para toda a imobiliária e grava quem dispensou e quando', async () => {
    const { tenantId, owner, token } = await createOwner()
    const secondOwner = await createUser(tenantId, 'OWNER')

    const response = await dismiss(token)

    expect(response.status).toBe(200)
    expect((await response.json()).dismissed).toBe(true)
    expect((await (await getOnboarding(await tokenFor(secondOwner))).json()).dismissed).toBe(true)
    const stored = await prisma.agencyOnboarding.findUniqueOrThrow({ where: { tenantId } })
    expect(stored.dismissedById).toBe(owner.id)
    expect(stored.dismissedAt).toBeInstanceOf(Date)
  })

  it('repetir mantém quem dispensou primeiro', async () => {
    const { tenantId, owner, token } = await createOwner()
    const secondOwner = await createUser(tenantId, 'OWNER')
    await dismiss(token)
    const first = await prisma.agencyOnboarding.findUniqueOrThrow({ where: { tenantId } })

    const response = await dismiss(await tokenFor(secondOwner))

    expect(response.status).toBe(200)
    const stored = await prisma.agencyOnboarding.findUniqueOrThrow({ where: { tenantId } })
    expect(stored.dismissedById).toBe(owner.id)
    expect(stored.dismissedAt).toEqual(first.dismissedAt)
  })

  it('aguenta dois cliques ao mesmo tempo sem erro', async () => {
    const { tenantId, token } = await createOwner()

    const responses = await Promise.all([dismiss(token), dismiss(token)])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
    expect(await prisma.agencyOnboarding.count({ where: { tenantId } })).toBe(1)
  })

  it.each(['AGENT', 'RENTER'] as const)('não deixa %s dispensar', async (role) => {
    const { tenantId } = await createOwner()
    const user = await createUser(tenantId, role)

    expect((await dismiss(await tokenFor(user))).status).toBe(403)
    expect(await prisma.agencyOnboarding.count({ where: { tenantId } })).toBe(0)
  })

  it('não deixa o dono de uma conta de corretor autônomo dispensar', async () => {
    const { tenantId, token } = await createOwner('BROKER')

    expect((await dismiss(token)).status).toBe(403)
    expect(await prisma.agencyOnboarding.count({ where: { tenantId } })).toBe(0)
  })
})
