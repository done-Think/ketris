import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaAgencyOverviewRepository } from '../../infrastructure/prisma-agency-overview.repository'

const repository = new PrismaAgencyOverviewRepository()
const now = new Date()
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 3600_000)

describe('PrismaAgencyOverviewRepository (integração)', () => {
  let tenantId: string
  let brokerId: string
  let soldContractId: string

  async function contractFor(title: string, amount: number, activatedAt: Date) {
    const property = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: brokerId,
        title,
        purpose: 'RENT',
        type: 'APARTMENT',
        price: amount,
        status: 'RENTED',
        createdAt: daysAgo(30),
      },
    })
    const opportunity = await prisma.opportunity.create({
      data: {
        tenantId,
        propertyId: property.id,
        responsibleId: brokerId,
        interestedName: 'Locatário',
        interestedEmail: `${randomUUID()}@agency.example.test`,
        proposedValue: amount,
        status: 'ACCEPTED',
      },
    })
    return prisma.contract.create({
      data: {
        tenantId,
        propertyId: property.id,
        sourceOpportunityId: opportunity.id,
        code: `AGENCY-${randomUUID()}`,
        amount,
        dueDay: 10,
        startDate: activatedAt,
        endDate: new Date(activatedAt.getTime() + 365 * 24 * 3600_000),
        adjustmentIndex: 'IGPM',
        guaranteeType: 'DEPOSIT',
        status: 'ACTIVE',
        activatedAt,
      },
    })
  }

  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({ data: { name: 'Painel', slug: `agency-${randomUUID()}` } })
    ).id
    brokerId = (
      await prisma.user.create({
        data: {
          tenantId,
          name: 'Marina',
          email: `marina-${randomUUID()}@agency.example.test`,
          passwordHash: 'hash-fake',
          role: 'AGENT',
        },
      })
    ).id
    soldContractId = (await contractFor('Venda do corretor', 3000, daysAgo(1))).id
    const imported = await contractFor('Contrato importado', 9000, now)
    await prisma.contractAuditEvent.create({
      data: { tenantId, contractId: imported.id, action: 'IMPORTED' },
    })
  })

  afterAll(async () => {
    await prisma.contract.deleteMany({ where: { tenantId } })
    await prisma.opportunity.deleteMany({ where: { tenantId } })
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('ranqueia os corretores sem contar o contrato importado por planilha', async () => {
    const [broker, ...others] = await repository.getTopBrokers(tenantId)

    expect(others).toEqual([])
    expect(broker).toMatchObject({ id: brokerId, salesCount: 1, revenueTotal: 3000 })
    expect(broker.recentSales.map((sale) => sale.id)).toEqual([soldContractId])
  })

  it('deixa o contrato importado por planilha fora das atividades recentes', async () => {
    const activities = await repository.getRecentActivities(tenantId)

    expect(
      activities.filter((activity) => activity.type === 'CONTRACT').map((activity) => activity.id),
    ).toEqual([soldContractId])
  })
})
