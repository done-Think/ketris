import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import {
  createLandlordScenario,
  createLandlordTenant,
  createLandlordUser,
  landlordRequest,
  linkLandlordAccount,
  removeLandlordTenants,
} from '@server/shared/tests/fixtures/landlord-contract'

import { GET as getOwnerStatement } from '../../owner-statement/route'

const tenantIds: string[] = []
const tokens = new JoseTokenService()

type Scenario = Awaited<ReturnType<typeof createLandlordScenario>>

async function addRentedProperty(s: Scenario, title: string, amount: number) {
  const property = await prisma.property.create({
    data: {
      tenantId: s.agency.id,
      responsibleId: s.agent.id,
      title,
      purpose: 'RENT',
      type: 'HOUSE',
      price: amount,
      status: 'RENTED',
    },
  })
  const opportunity = await prisma.opportunity.create({
    data: {
      tenantId: s.agency.id,
      propertyId: property.id,
      responsibleId: s.agent.id,
      interestedName: 'Rui',
      interestedEmail: 'rui@landlord.test',
      proposedValue: amount,
      status: 'ACCEPTED',
    },
  })
  const contract = await prisma.contract.create({
    data: {
      tenantId: s.agency.id,
      propertyId: property.id,
      sourceOpportunityId: opportunity.id,
      code: randomUUID(),
      amount,
      dueDay: 12,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      adjustmentIndex: 'IPCA',
      guaranteeType: 'DEPOSIT',
      status: 'ACTIVE',
      parties: {
        create: [
          { role: 'LANDLORD', name: 'Paula', cpf: '00000000000', email: s.landlord.email },
          { role: 'RENTER', name: 'Rui', cpf: '22222222222', email: 'rui@landlord.test' },
        ],
      },
    },
    include: { parties: true },
  })
  const charge = await prisma.charge.create({
    data: {
      tenantId: s.agency.id,
      contractId: contract.id,
      type: 'RECEIVABLE',
      code: randomUUID(),
      amount,
      dueDate: new Date('2026-10-12'),
      status: 'PENDING',
    },
  })
  const party = contract.parties.find((candidate) => candidate.role === 'LANDLORD')!
  return { property, contract, charge, party }
}

const markPaid = (chargeId: string, paidAt: string) =>
  prisma.charge.update({
    where: { id: chargeId },
    data: { status: 'PAID', paidAt: new Date(paidAt), paymentMethod: 'PIX' },
  })

async function statement(token: string, month = '2026-10') {
  const response = await getOwnerStatement(
    landlordRequest(`financial/owner-statement?month=${month}`, token),
  )
  return { status: response.status, body: await response.json() }
}

describe('GET /api/financial/owner-statement', () => {
  let s: Scenario

  beforeEach(async () => {
    s = await createLandlordScenario(tenantIds)
  })

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  it('shows nothing to the owner before the agency links the account', async () => {
    expect(await statement(s.landlord.token)).toEqual({
      status: 200,
      body: {
        month: '2026-10',
        properties: [],
        totals: { rent: 0, lateFees: 0, received: 0, open: 0 },
      },
    })
  })

  it('splits the statement of an owner with two properties and adds up the total', async () => {
    const second = await addRentedProperty(s, 'Casa do Jardim', 2000)
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await linkLandlordAccount(second.party.id, s.landlord.id)
    await markPaid(s.charge.id, '2026-10-10')
    await markPaid(second.charge.id, '2026-10-12')

    const { status, body } = await statement(s.landlord.token)

    expect(status).toBe(200)
    expect(
      body.properties.map((property: { propertyTitle: string; agencyName: string }) => [
        property.propertyTitle,
        property.agencyName,
      ]),
    ).toEqual([
      ['Apartamento da Paula', 'Imobiliária Parceira'],
      ['Casa do Jardim', 'Imobiliária Parceira'],
    ])
    expect(body.properties[0].received).toEqual([
      expect.objectContaining({ chargeId: s.charge.id, paidAt: '2026-10-10', received: 3000 }),
    ])
    expect(body.totals).toEqual({ rent: 5000, lateFees: 0, received: 5000, open: 0 })
  })

  it('places a payment in the month it was paid, not the month it was due', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await markPaid(s.charge.id, '2026-11-02')

    const october = await statement(s.landlord.token, '2026-10')
    const november = await statement(s.landlord.token, '2026-11')

    expect(october.body.totals).toEqual({ rent: 0, lateFees: 0, received: 0, open: 0 })
    expect(november.body.totals).toEqual({ rent: 3000, lateFees: 0, received: 3000, open: 0 })
  })

  it('shows the charge still open in the month it is due', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)

    const { body } = await statement(s.landlord.token)

    expect(body.properties[0].open).toEqual([
      expect.objectContaining({ chargeId: s.charge.id, amount: 3000, dueDate: '2026-10-10' }),
    ])
    expect(body.totals.open).toBe(3000)
  })

  it('hides the statement from another owner and from the agency owner', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const otherTenant = await createLandlordTenant(tenantIds, 'INDIVIDUAL', 'Outra dona')
    const otherOwner = await createLandlordUser(otherTenant.id, 'OWNER')

    expect((await statement(otherOwner.token)).body.properties).toEqual([])
    expect((await statement(s.admin.token)).body.properties).toEqual([])
  })

  it('shows the agency property owner account the properties it owns', async () => {
    const owner = await prisma.user.create({
      data: {
        tenantId: s.agency.id,
        role: 'PROPERTY_OWNER',
        name: 'Dono cadastrado',
        email: `${randomUUID()}@landlord.test`,
        passwordHash: 'test',
      },
    })
    await prisma.property.update({ where: { id: s.property.id }, data: { ownerId: owner.id } })

    const { body } = await statement(await tokens.sign(owner))

    expect(body.properties).toEqual([
      expect.objectContaining({
        propertyId: s.property.id,
        contracts: [{ id: s.contract.id, code: s.contract.code }],
      }),
    ])
  })

  it.each(['AGENT', 'RENTER'] as const)('refuses the %s role', async (role) => {
    const user = await createLandlordUser(s.agency.id, role)

    expect((await statement(user.token)).status).toBe(403)
  })

  it('rejects an invalid month', async () => {
    expect((await statement(s.landlord.token, '2026-13')).status).toBe(400)
  })
})
