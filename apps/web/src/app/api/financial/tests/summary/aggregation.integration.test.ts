import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

import { GET } from '../../summary/route'

const afternoonOfNovember20InSaoPaulo = new Date('2026-11-20T15:00:00.000Z')

type SeedCharge = {
  amount: number
  dueDate: string
  status: 'PENDING' | 'SCHEDULED' | 'PAID' | 'CANCELED'
  type?: 'RECEIVABLE' | 'PAYABLE'
}

describe('/api/financial/summary — totais somados no banco (integração)', () => {
  const tokenService = new JoseTokenService()
  const tenantIds: string[] = []
  let ownerToken: string

  async function seed(tenantId: string, charges: SeedCharge[]) {
    await prisma.charge.createMany({
      data: charges.map((charge) => ({
        tenantId,
        code: `COB-${randomUUID()}`,
        description: 'Aluguel',
        type: charge.type ?? 'RECEIVABLE',
        amount: charge.amount,
        dueDate: new Date(`${charge.dueDate}T00:00:00.000Z`),
        status: charge.status,
      })),
    })
  }

  async function newTenant(label: string) {
    const tenant = await prisma.tenant.create({
      data: { name: `Tenant ${label}`, slug: `financial-aggregation-${randomUUID()}` },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(afternoonOfNovember20InSaoPaulo)

    const tenantId = await newTenant('Resumo')
    const owner = await prisma.user.create({
      data: {
        tenantId,
        name: 'Dona',
        email: `financial-aggregation-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId: owner.tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })

    await seed(tenantId, [
      { amount: 0.1, dueDate: '2026-11-05', status: 'PENDING' },
      { amount: 0.2, dueDate: '2026-11-25', status: 'SCHEDULED' },
      { amount: 0.7, dueDate: '2026-11-10', status: 'PAID' },
      { amount: 3.33, dueDate: '2026-11-20', status: 'PENDING' },
      { amount: 1000, dueDate: '2026-11-12', status: 'CANCELED' },
      { amount: 5000, dueDate: '2026-11-15', status: 'PENDING', type: 'PAYABLE' },
      { amount: 1234.56, dueDate: '2026-10-03', status: 'PENDING' },
      { amount: 0.01, dueDate: '2026-10-31', status: 'PAID' },
      { amount: 0.1, dueDate: '2026-06-01', status: 'SCHEDULED' },
      { amount: 0.2, dueDate: '2026-06-15', status: 'PAID' },
      { amount: 10, dueDate: '2026-05-31', status: 'PENDING' },
    ])
    await seed(await newTenant('Vizinho'), [
      { amount: 777, dueDate: '2026-11-05', status: 'PENDING' },
      { amount: 888, dueDate: '2026-10-05', status: 'PAID' },
    ])
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    vi.useRealTimers()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  async function getSummary() {
    const response = await GET(
      new NextRequest('http://localhost/api/financial/summary', {
        headers: { authorization: `Bearer ${ownerToken}` },
      }),
    )

    expect(response.status).toBe(200)
    return response.json()
  }

  it('soma cada mês da série em centavos exatos, sem canceladas, a pagar nem outro tenant', async () => {
    const body = await getSummary()

    expect(body.monthlySeries).toEqual([
      { year: 2026, month: 6, total: 0.3 },
      { year: 2026, month: 7, total: 0 },
      { year: 2026, month: 8, total: 0 },
      { year: 2026, month: 9, total: 0 },
      { year: 2026, month: 10, total: 1234.57 },
      { year: 2026, month: 11, total: 4.33 },
    ])
  })

  it('mantém o a receber do mês, o atrasado e a inadimplência calculados até hoje em São Paulo', async () => {
    const body = await getSummary()

    expect(body.monthlyReceivable).toBe(3.63)
    expect(body.overdueTotal).toBe(1244.76)
    expect(body.defaultRatePercentage).toBe((1244.76 / 1249.2) * 100)
  })

  it('busca os valores das cobranças numa única consulta agregada', async () => {
    const queryRaw = prisma.$queryRaw.bind(prisma)
    const chargeAggregate = prisma.charge.aggregate.bind(prisma.charge)
    const chargeFindMany = prisma.charge.findMany.bind(prisma.charge)
    const rawQuery = vi
      .spyOn(prisma, '$queryRaw')
      .mockImplementation(((...args: Parameters<typeof queryRaw>) =>
        queryRaw(...args)) as typeof prisma.$queryRaw)
    const aggregate = vi
      .spyOn(prisma.charge, 'aggregate')
      .mockImplementation(((...args: Parameters<typeof chargeAggregate>) =>
        chargeAggregate(...args)) as typeof prisma.charge.aggregate)
    const findMany = vi
      .spyOn(prisma.charge, 'findMany')
      .mockImplementation(((...args: Parameters<typeof chargeFindMany>) =>
        chargeFindMany(...args)) as typeof prisma.charge.findMany)

    await getSummary()

    expect(rawQuery).toHaveBeenCalledOnce()
    expect(aggregate).not.toHaveBeenCalled()
    expect(findMany).toHaveBeenCalledOnce()
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'PENDING' }), take: 5 }),
    )
  })
})
