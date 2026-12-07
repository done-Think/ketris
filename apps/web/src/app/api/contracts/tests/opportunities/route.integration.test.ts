import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { GET } from '../../opportunities/route'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'

const tenants: string[] = []
let ownerToken: string, agentToken: string, renterToken: string
let eligibleId: string, ownerId: string

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: 'Catálogo Contracts', slug: `contracts-catalog-${randomUUID()}` },
  })
  const foreign = await prisma.tenant.create({
    data: { name: 'Outro tenant', slug: `contracts-catalog-${randomUUID()}` },
  })
  tenants.push(tenant.id, foreign.id)
  const createUser = (role: 'OWNER' | 'AGENT' | 'RENTER' | 'PROPERTY_OWNER') =>
    prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Pessoa do catálogo',
        email: `${randomUUID()}@example.test`,
        passwordHash: 'test-only',
        role,
      },
    })
  const [owner, agent, renter, propertyOwner] = await Promise.all([
    createUser('OWNER'),
    createUser('AGENT'),
    createUser('RENTER'),
    createUser('PROPERTY_OWNER'),
  ])
  const tokens = new JoseTokenService()
  ownerToken = await tokens.sign(owner)
  agentToken = await tokens.sign(agent)
  renterToken = await tokens.sign(renter)
  ownerId = propertyOwner.id
  const property = await prisma.property.create({
    data: {
      tenantId: tenant.id,
      responsibleId: agent.id,
      ownerId: propertyOwner.id,
      title: 'Apartamento elegível',
      purpose: 'RENT',
      type: 'APARTMENT',
      price: 2500,
    },
  })
  const otherProperty = await prisma.property.create({
    data: {
      tenantId: tenant.id,
      responsibleId: owner.id,
      title: 'Outra responsabilidade',
      purpose: 'RENT',
      type: 'HOUSE',
      price: 2000,
    },
  })
  const createOpportunity = async (
    propertyId: string,
    status: 'ACCEPTED' | 'SENT',
    archived = false,
  ) =>
    prisma.opportunity.create({
      data: {
        tenantId: tenant.id,
        propertyId,
        responsibleId: await propertyResponsibleId(prisma, propertyId),
        status,
        interestedName: 'Interessado do catálogo',
        interestedEmail: `${randomUUID()}@example.test`,
        proposedValue: 2450.75,
        archivedAt: archived ? new Date() : null,
      },
    })
  eligibleId = (await createOpportunity(property.id, 'ACCEPTED')).id
  await createOpportunity(property.id, 'SENT')
  await createOpportunity(property.id, 'ACCEPTED', true)
  await createOpportunity(otherProperty.id, 'ACCEPTED')
  const linked = await createOpportunity(property.id, 'ACCEPTED')
  await prisma.contract.create({
    data: {
      tenantId: tenant.id,
      propertyId: property.id,
      sourceOpportunityId: linked.id,
      code: `CAT-${randomUUID()}`,
      amount: 2450.75,
      dueDay: 5,
      startDate: new Date('2031-01-01'),
      endDate: new Date('2032-01-01'),
      adjustmentIndex: 'IPCA',
      guaranteeType: 'DEPOSIT',
    },
  })
  const foreignUser = await prisma.user.create({
    data: {
      tenantId: foreign.id,
      name: 'Outra gestão',
      email: `${randomUUID()}@example.test`,
      passwordHash: 'test-only',
      role: 'OWNER',
    },
  })
  const foreignProperty = await prisma.property.create({
    data: {
      tenantId: foreign.id,
      responsibleId: foreignUser.id,
      title: 'Privado',
      purpose: 'RENT',
      type: 'HOUSE',
      price: 1000,
    },
  })
  await prisma.opportunity.create({
    data: {
      tenantId: foreign.id,
      propertyId: foreignProperty.id,
      responsibleId: await propertyResponsibleId(prisma, foreignProperty.id),
      interestedName: 'Pessoa privada',
      interestedEmail: 'private@example.test',
      proposedValue: 1000,
      status: 'ACCEPTED',
    },
  })
})
afterAll(async () => {
  for (const id of tenants) {
    await prisma.contract.deleteMany({ where: { tenantId: id } })
    await prisma.tenant.delete({ where: { id } })
  }
})
function request(token: string, query = '') {
  return new NextRequest(`http://localhost/api/contracts/opportunities${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}
it('pagina e busca somente propostas aceitas, não arquivadas e sem contrato no tenant do gestor', async () => {
  const page = await GET(request(ownerToken, '?page=1&pageSize=1'))
  expect(page.status).toBe(200)
  const body = await page.json()
  expect(body.totalCount).toBe(2)
  expect(body.items).toHaveLength(1)
  const second = await (await GET(request(ownerToken, '?page=2&pageSize=1'))).json()
  expect(second.items).toHaveLength(1)
  expect(second.items[0].id).not.toBe(body.items[0].id)
  const filtered = await (
    await GET(request(ownerToken, '?search=Apartamento%20eleg%C3%ADvel'))
  ).json()
  expect(filtered.items.map((item: { id: string }) => item.id)).toEqual([eligibleId])
  expect(filtered.items[0]).toMatchObject({
    proposedValue: 2450.75,
    owner: { id: ownerId, name: 'Pessoa do catálogo' },
  })
  expect(filtered.items[0]).not.toHaveProperty('passwordHash')
  expect(filtered.items[0]).not.toHaveProperty('tenantId')
})
it('restringe o corretor aos imóveis sob sua responsabilidade', async () => {
  const response = await GET(request(agentToken))
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(body.totalCount).toBe(1)
  expect(body.items.map((item: { id: string }) => item.id)).toEqual([eligibleId])
})
it('recusa locatários e campos de query desconhecidos', async () => {
  expect((await GET(request(renterToken))).status).toBe(403)
  expect((await GET(request(ownerToken, '?tenantId=other'))).status).toBe(400)
  expect((await GET(request(ownerToken, '?page=0'))).status).toBe(400)
})
it('preenche o locador com o contato de proprietário do CRM quando o imóvel tem um', async () => {
  const tenantId = tenants[0]
  const manager = await prisma.user.findFirstOrThrow({ where: { tenantId, role: 'OWNER' } })
  const contact = await prisma.contact.create({
    data: {
      tenantId,
      name: 'Proprietária do CRM',
      email: `${randomUUID()}@example.test`,
      phone: '11988887777',
      type: 'OWNER',
    },
  })
  const property = await prisma.property.create({
    data: {
      tenantId,
      responsibleId: manager.id,
      ownerId,
      ownerContactId: contact.id,
      title: 'Casa com proprietária no CRM',
      purpose: 'RENT',
      type: 'HOUSE',
      price: 3000,
    },
  })
  await prisma.opportunity.create({
    data: {
      tenantId,
      propertyId: property.id,
      responsibleId: manager.id,
      status: 'ACCEPTED',
      interestedName: 'Interessada na casa',
      interestedEmail: `${randomUUID()}@example.test`,
      proposedValue: 3000,
    },
  })

  const body = await (
    await GET(request(ownerToken, '?search=Casa%20com%20propriet%C3%A1ria'))
  ).json()

  expect(body.items).toHaveLength(1)
  expect(body.items[0].owner).toEqual({
    id: contact.id,
    name: 'Proprietária do CRM',
    email: contact.email,
    phone: '11988887777',
  })
})
