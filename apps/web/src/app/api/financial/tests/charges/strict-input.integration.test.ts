import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import { POST as registerPayment } from '../../charges/[id]/payment/route'
import { PATCH as updateCharge } from '../../charges/[id]/route'
import { POST as createCharge } from '../../charges/route'

const tokenService = new JoseTokenService()
let tenantId: string
let token: string

function request(path: string, method: string, body: unknown) {
  return new NextRequest(`http://localhost/api/financial/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const validCharge = {
  description: 'Conta de luz',
  type: 'PAYABLE',
  amount: 180.45,
  dueDate: businessDate(90),
  status: 'PENDING',
}

function businessDate(dayOffset: number) {
  const today = calendarDateInTimeZone(new Date())
  return new Date(today.getTime() + dayOffset * 86_400_000).toISOString().slice(0, 10)
}

async function newCharge() {
  const response = await createCharge(request('charges', 'POST', validCharge))
  expect(response.status).toBe(201)
  return (await response.json()).charge as { id: string }
}

async function chargeCount() {
  return prisma.charge.count({ where: { tenantId } })
}

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: 'Tenant Financial Strict', slug: `financial-strict-${randomUUID()}` },
  })
  tenantId = tenant.id
  const owner = await prisma.user.create({
    data: {
      tenantId,
      name: 'Proprietário',
      email: `financial-strict-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role: 'OWNER',
    },
  })
  token = await tokenService.sign({
    id: owner.id,
    tenantId: owner.tenantId,
    name: owner.name,
    email: owner.email,
    role: owner.role,
    active: owner.active,
    membershipApprovedAt: owner.membershipApprovedAt,
  })
})

afterAll(async () => {
  if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  await prisma.$disconnect()
})

describe('validação estrita de datas e valores das cobranças (integração)', () => {
  it.each([
    ['nula', null],
    ['zero', 0],
    ['vazia', ''],
    ['com horário', '2026-12-10T00:00:00.000Z'],
    ['inexistente', '2026-02-30'],
    ['em outro formato', '10/12/2026'],
  ])('recusa criar cobrança com vencimento %s sem gravar nada', async (_label, dueDate) => {
    const before = await chargeCount()

    const response = await createCharge(request('charges', 'POST', { ...validCharge, dueDate }))
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('VALIDATION_ERROR')
    expect(json.error.issues).toEqual([expect.objectContaining({ path: 'dueDate' })])
    expect(await chargeCount()).toBe(before)
  })

  it('grava o vencimento como a data do calendário informada', async () => {
    const dueDate = `${new Date().getUTCFullYear() + 2}-03-01`
    const response = await createCharge(request('charges', 'POST', { ...validCharge, dueDate }))
    const { charge } = await response.json()

    expect(response.status).toBe(201)
    expect(charge.dueDate).toBe(`${dueDate}T00:00:00.000Z`)
  })

  it.each(['0001-01-01', '9999-12-31'])(
    'recusa o vencimento %s, fora da faixa de 5 anos atrás a 10 anos à frente',
    async (dueDate) => {
      const before = await chargeCount()
      const response = await createCharge(request('charges', 'POST', { ...validCharge, dueDate }))
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.issues).toEqual([
        expect.objectContaining({
          path: 'dueDate',
          message: 'O vencimento deve ficar entre 5 anos atrás e 10 anos à frente.',
        }),
      ])
      expect(await chargeCount()).toBe(before)
    },
  )

  it.each([10.005, 0.001, 1500.999])(
    'recusa criar cobrança com valor de 3 casas decimais (%s)',
    async (amount) => {
      const before = await chargeCount()

      const response = await createCharge(request('charges', 'POST', { ...validCharge, amount }))
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.issues).toEqual([
        expect.objectContaining({ path: 'amount', code: 'not_multiple_of' }),
      ])
      expect(await chargeCount()).toBe(before)
    },
  )

  it.each([0.01, 0.07, 1500.1, 9999999999.99])(
    'aceita valor com até 2 casas (%s)',
    async (amount) => {
      const response = await createCharge(request('charges', 'POST', { ...validCharge, amount }))

      expect(response.status).toBe(201)
      expect((await response.json()).charge.amount).toBe(amount)
    },
  )

  it('recusa editar o vencimento para nulo ou o valor para 3 casas sem alterar a cobrança', async () => {
    const charge = await newCharge()
    const before = await prisma.charge.findUniqueOrThrow({ where: { id: charge.id } })

    const nullDate = await updateCharge(
      request(`charges/${charge.id}`, 'PATCH', { dueDate: null }),
      params(charge.id),
    )
    const thinAmount = await updateCharge(
      request(`charges/${charge.id}`, 'PATCH', { amount: 99.999 }),
      params(charge.id),
    )

    expect([nullDate.status, thinAmount.status]).toEqual([400, 400])
    expect(await prisma.charge.findUniqueOrThrow({ where: { id: charge.id } })).toEqual(before)
  })

  it('recusa pagamento com data no futuro no fuso de São Paulo e mantém a cobrança em aberto', async () => {
    const charge = await newCharge()

    const response = await registerPayment(
      request(`charges/${charge.id}/payment`, 'POST', {
        paidAt: businessDate(1),
        paymentMethod: 'PIX',
      }),
      params(charge.id),
    )
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.issues).toEqual([
      expect.objectContaining({
        path: 'paidAt',
        message: 'A data do pagamento não pode ser no futuro.',
      }),
    ])
    expect(
      await prisma.charge.findUniqueOrThrow({
        where: { id: charge.id },
        select: { status: true, paidAt: true },
      }),
    ).toEqual({ status: 'PENDING', paidAt: null })
  })

  it.each([
    ['nula', null],
    ['zero', 0],
    ['com horário', `${businessDate(0)}T10:00:00.000Z`],
  ])('recusa pagamento com data %s', async (_label, paidAt) => {
    const charge = await newCharge()

    const response = await registerPayment(
      request(`charges/${charge.id}/payment`, 'POST', { paidAt, paymentMethod: 'PIX' }),
      params(charge.id),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error.issues).toEqual([
      expect.objectContaining({ path: 'paidAt' }),
    ])
  })

  it('aceita pagamento com a data de hoje no fuso de São Paulo', async () => {
    const charge = await newCharge()
    const today = businessDate(0)

    const response = await registerPayment(
      request(`charges/${charge.id}/payment`, 'POST', { paidAt: today, paymentMethod: 'PIX' }),
      params(charge.id),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).charge).toMatchObject({
      status: 'PAID',
      paidAt: `${today}T00:00:00.000Z`,
    })
  })
})
