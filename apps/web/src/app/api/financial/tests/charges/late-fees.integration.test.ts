import { randomUUID } from 'node:crypto'

import dayjs from 'dayjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import { GET as getCharge } from '../../charges/[id]/route'
import { GET as getHistory } from '../../charges/[id]/history/route'
import { POST as waiveLateFees } from '../../charges/[id]/late-fee-waiver/route'
import { POST as registerPayment } from '../../charges/[id]/payment/route'
import { POST as reversePayment } from '../../charges/[id]/payment-reversal/route'
import { GET as listCharges } from '../../charges/route'

type Role = 'OWNER' | 'AGENT' | 'RENTER'

const tokenService = new JoseTokenService()
const tenantIds: string[] = []
const tokens = {} as Record<Role, string>
let tenantId: string
let contractId: string
let ownContractId: string
let otherTenantToken: string

const today = dayjs(calendarDateInTimeZone(new Date()))
const day = (offset: number) => today.add(offset, 'day').format('YYYY-MM-DD')
const params = (id: string) => ({ params: Promise.resolve({ id }) })

async function createUser(tenant: string, role: Role) {
  const user = await prisma.user.create({
    data: {
      tenantId: tenant,
      name: `Usuário ${role}`,
      email: `late-fees-${role.toLowerCase()}-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role,
    },
  })
  return { user, token: await tokenService.sign(user) }
}

function request(token: string, path: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost/api/financial/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function createContract(renterId: string, rates: { lateFeeRate: number | null }) {
  const property = await prisma.property.create({
    data: {
      tenantId,
      responsibleId: (await prisma.user.findFirstOrThrow({ where: { tenantId, role: 'OWNER' } }))
        .id,
      title: 'Apartamento com encargos',
      purpose: 'RENT',
      type: 'APARTMENT',
      price: 2500,
      status: 'RENTED',
    },
  })
  const opportunity = await prisma.opportunity.create({
    data: {
      tenantId,
      propertyId: property.id,
      responsibleId: await propertyResponsibleId(prisma, property.id),
      interestedName: 'Locatária',
      interestedEmail: 'locataria@example.com',
      proposedValue: 2500,
      status: 'ACCEPTED',
    },
  })
  const contract = await prisma.contract.create({
    data: {
      tenantId,
      propertyId: property.id,
      sourceOpportunityId: opportunity.id,
      code: `CTR-${randomUUID()}`,
      amount: 2500,
      dueDay: 5,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2028-01-01'),
      adjustmentIndex: 'IGPM',
      guaranteeType: 'DEPOSIT',
      status: 'ACTIVE',
      lateFeeRate: rates.lateFeeRate,
      monthlyInterestRate: rates.lateFeeRate === null ? null : 0,
      parties: {
        create: [
          {
            role: 'RENTER',
            name: 'Locatária',
            cpf: '22222222222',
            email: 'locataria@example.com',
            userId: renterId,
          },
        ],
      },
    },
  })
  return contract.id
}

async function createCharge(data: {
  contractId: string | null
  dueDate: string
  type?: 'RECEIVABLE' | 'PAYABLE'
}) {
  const charge = await prisma.charge.create({
    data: {
      tenantId,
      contractId: data.contractId,
      description: data.contractId ? null : 'Avulsa',
      code: `COB-${randomUUID()}`,
      type: data.type ?? 'RECEIVABLE',
      amount: 2500,
      dueDate: new Date(`${data.dueDate}T00:00:00.000Z`),
      status: 'PENDING',
    },
  })
  return charge.id
}

async function readCharge(id: string, token = tokens.OWNER) {
  const response = await getCharge(request(token, `charges/${id}`), params(id))
  expect(response.status).toBe(200)
  return (await response.json()).charge
}

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: 'Encargos na cobrança', slug: `late-fees-${randomUUID()}` },
  })
  tenantId = tenant.id
  tenantIds.push(tenantId)
  tokens.OWNER = (await createUser(tenantId, 'OWNER')).token
  const renter = await createUser(tenantId, 'RENTER')
  tokens.RENTER = renter.token
  tokens.AGENT = (await createUser(tenantId, 'AGENT')).token
  const otherTenant = await prisma.tenant.create({
    data: { name: 'Outra imobiliária', slug: `late-fees-other-${randomUUID()}` },
  })
  tenantIds.push(otherTenant.id)
  otherTenantToken = (await createUser(otherTenant.id, 'OWNER')).token
  await prisma.agencyLateFeeSettings.create({
    data: { tenantId, lateFeeRate: 2, monthlyInterestRate: 1 },
  })
  contractId = await createContract(renter.user.id, { lateFeeRate: null })
  ownContractId = await createContract(renter.user.id, { lateFeeRate: 10 })
})

afterAll(async () => {
  await prisma.charge.deleteMany({ where: { tenantId: { in: tenantIds } } })
  await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
  await prisma.$disconnect()
})

describe('multa e juros na cobrança (integração)', () => {
  it('cobrança atrasada há 15 dias traz original, multa, juros e total para hoje', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })

    expect(await readCharge(id)).toMatchObject({
      status: 'OVERDUE',
      amount: 2500,
      lateFees: {
        lateFeeRate: 2,
        monthlyInterestRate: 1,
        daysLate: 15,
        lateFee: 50,
        interest: 12.5,
        total: 2562.5,
      },
    })
  })

  it('cobrança que vence hoje ainda não tem encargos', async () => {
    const id = await createCharge({ contractId, dueDate: day(0) })

    expect((await readCharge(id)).lateFees).toMatchObject({ daysLate: 0, total: 2500 })
  })

  it('o contrato com taxas próprias não usa o padrão da conta', async () => {
    const id = await createCharge({ contractId: ownContractId, dueDate: day(-3) })

    expect((await readCharge(id)).lateFees).toMatchObject({
      lateFeeRate: 10,
      monthlyInterestRate: 0,
      lateFee: 250,
      interest: 0,
      total: 2750,
    })
  })

  it('avulsa e conta a pagar não têm encargos', async () => {
    const loose = await createCharge({ contractId: null, dueDate: day(-15) })
    const payable = await createCharge({ contractId, dueDate: day(-15), type: 'PAYABLE' })

    expect((await readCharge(loose)).lateFees).toBeNull()
    expect((await readCharge(payable)).lateFees).toBeNull()
  })

  it('a lista e o locatário veem o mesmo total', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })
    const list = await listCharges(request(tokens.OWNER, 'charges?status=OVERDUE&pageSize=100'))
    const item = (await list.json()).items.find((charge: { id: string }) => charge.id === id)

    expect(item.lateFees).toMatchObject({ total: 2562.5 })
    expect((await readCharge(id, tokens.RENTER)).lateFees).toMatchObject({ total: 2562.5 })
  })

  it('a baixa grava os encargos da data do pagamento e o estorno apaga', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })

    const paid = await registerPayment(
      request(tokens.OWNER, `charges/${id}/payment`, 'POST', {
        paidAt: day(-5),
        paymentMethod: 'PIX',
      }),
      params(id),
    )
    expect(paid.status).toBe(200)
    expect((await paid.json()).charge.lateFees).toMatchObject({
      daysLate: 10,
      lateFee: 50,
      interest: 8.33,
      total: 2558.33,
    })
    const row = await prisma.charge.findUniqueOrThrow({ where: { id } })
    expect(row.paidAmount?.toNumber()).toBe(2558.33)
    expect(row.lateFeeAmount?.toNumber()).toBe(50)
    expect(row.interestAmount?.toNumber()).toBe(8.33)
    expect([row.paidLateFeeRate?.toNumber(), row.paidInterestRate?.toNumber()]).toEqual([2, 1])

    await prisma.agencyLateFeeSettings.update({
      where: { tenantId },
      data: { lateFeeRate: 10, monthlyInterestRate: 5 },
    })
    expect((await readCharge(id)).lateFees).toMatchObject({
      lateFeeRate: 2,
      monthlyInterestRate: 1,
      total: 2558.33,
    })
    await prisma.agencyLateFeeSettings.update({
      where: { tenantId },
      data: { lateFeeRate: 2, monthlyInterestRate: 1 },
    })

    const reversed = await reversePayment(
      request(tokens.OWNER, `charges/${id}/payment-reversal`, 'POST', { reason: 'Pix devolvido' }),
      params(id),
    )
    expect(reversed.status).toBe(200)
    const after = await prisma.charge.findUniqueOrThrow({ where: { id } })
    expect([
      after.paidAmount,
      after.lateFeeAmount,
      after.interestAmount,
      after.paidLateFeeRate,
      after.paidInterestRate,
    ]).toEqual([null, null, null, null, null])
    expect((await readCharge(id)).lateFees).toMatchObject({ daysLate: 15, total: 2562.5 })
  })

  it('pagamento em dia grava o valor original', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })

    await registerPayment(
      request(tokens.OWNER, `charges/${id}/payment`, 'POST', {
        paidAt: day(-15),
        paymentMethod: 'Boleto',
      }),
      params(id),
    )

    const row = await prisma.charge.findUniqueOrThrow({ where: { id } })
    expect(row.paidAmount?.toNumber()).toBe(2500)
    expect(row.lateFeeAmount?.toNumber()).toBe(0)
  })
})

describe('dispensa de multa e juros (integração)', () => {
  const waive = (id: string, body: unknown, token = tokens.OWNER) =>
    waiveLateFees(request(token, `charges/${id}/late-fee-waiver`, 'POST', body), params(id))

  it('dispensa a multa, mantém os juros e registra quem dispensou e o motivo', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })

    const response = await waive(id, {
      waiveLateFee: true,
      waiveInterest: false,
      reason: 'Primeiro atraso do contrato',
    })

    expect(response.status).toBe(200)
    expect((await response.json()).charge.lateFees).toMatchObject({
      lateFee: 0,
      interest: 12.5,
      total: 2512.5,
      lateFeeWaived: true,
      interestWaived: false,
    })
    const history = await getHistory(request(tokens.OWNER, `charges/${id}/history`), params(id))
    expect((await history.json()).events[0]).toMatchObject({
      action: 'LATE_FEES_WAIVED',
      changedFields: ['lateFee'],
      reason: 'Primeiro atraso do contrato',
      actorName: 'Usuário OWNER',
    })
  })

  it('a baixa depois da dispensa grava o valor sem o que foi dispensado', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })
    await waive(id, { waiveLateFee: true, waiveInterest: true, reason: 'Acordo com o locatário' })

    await registerPayment(
      request(tokens.OWNER, `charges/${id}/payment`, 'POST', {
        paidAt: day(-5),
        paymentMethod: 'PIX',
      }),
      params(id),
    )

    const row = await prisma.charge.findUniqueOrThrow({ where: { id } })
    expect(row.paidAmount?.toNumber()).toBe(2500)
    expect(row.lateFeeAmount?.toNumber()).toBe(0)
    expect(row.interestAmount?.toNumber()).toBe(0)
  })

  it('recusa quando não há o que dispensar', async () => {
    const loose = await createCharge({ contractId: null, dueDate: day(-15) })
    const waived = await createCharge({ contractId, dueDate: day(-15) })
    await waive(waived, { waiveLateFee: true, waiveInterest: false, reason: 'Primeira dispensa' })

    for (const id of [loose, waived]) {
      const response = await waive(id, {
        waiveLateFee: true,
        waiveInterest: false,
        reason: 'Dispensa repetida',
      })
      expect(response.status).toBe(409)
      expect((await response.json()).error.code).toBe('CHARGE_NOTHING_TO_WAIVE')
    }
  })

  it('recusa dispensar o que ainda está em zero: antes de vencer ou com juros de 0%', async () => {
    const notDue = await createCharge({ contractId, dueDate: day(0) })
    const noInterest = await createCharge({ contractId: ownContractId, dueDate: day(-15) })

    for (const [id, choice] of [
      [notDue, { waiveLateFee: true, waiveInterest: true }],
      [noInterest, { waiveLateFee: false, waiveInterest: true }],
    ] as const) {
      const response = await waive(id, { ...choice, reason: 'Acordo com o locatário' })
      expect(response.status).toBe(409)
      expect((await response.json()).error.code).toBe('CHARGE_NOTHING_TO_WAIVE')
    }
    const events = await prisma.chargeAuditEvent.count({
      where: { chargeId: { in: [notDue, noInterest] }, action: 'LATE_FEES_WAIVED' },
    })
    expect(events).toBe(0)
  })

  it('recusa cobrança paga e pedido sem multa nem juros', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })
    await registerPayment(
      request(tokens.OWNER, `charges/${id}/payment`, 'POST', {
        paidAt: day(-1),
        paymentMethod: 'PIX',
      }),
      params(id),
    )

    const paid = await waive(id, { waiveLateFee: true, waiveInterest: true, reason: 'Tarde' })
    const empty = await waive(id, { waiveLateFee: false, waiveInterest: false, reason: 'Nada' })

    expect(paid.status).toBe(409)
    expect((await paid.json()).error.code).toBe('CHARGE_ALREADY_SETTLED')
    expect(empty.status).toBe(400)
  })

  it('só o dono da conta dispensa, e outra conta vê a cobrança como inexistente', async () => {
    const id = await createCharge({ contractId, dueDate: day(-15) })
    const body = { waiveLateFee: true, waiveInterest: true, reason: 'Tentativa sem permissão' }

    expect((await waive(id, body, tokens.AGENT)).status).toBe(403)
    expect((await waive(id, body, tokens.RENTER)).status).toBe(403)
    expect((await waive(id, body, otherTenantToken)).status).toBe(404)
    expect((await readCharge(id)).lateFees).toMatchObject({
      lateFeeWaived: false,
      interestWaived: false,
    })
  })
})
