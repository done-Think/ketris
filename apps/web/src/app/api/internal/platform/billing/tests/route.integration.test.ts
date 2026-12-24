import { randomUUID } from 'node:crypto'

import type { TenantStatus } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { platformToday } from '@server/platform/domain/prepaid-access'
import { AsaasAccessPaymentGateway } from '@server/platform/infrastructure/asaas-access-payment-gateway'
import { PrismaPlatformPlanRepository } from '@server/platform/infrastructure/prisma-platform-plan.repository'
import { PrismaTenantAccessPaymentRepository } from '@server/platform/infrastructure/prisma-tenant-access-payment.repository'
import { SesMailer } from '@server/shared/email/ses-mailer'

import { GET } from '../route'

const secret = 'integration-platform-billing-secret-32-bytes'
const updatedAt = new Date('2026-12-01T00:00:00.000Z')

function shiftDays(date: Date, days: number) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days))
}

describe('GET /api/internal/platform/billing (integration)', () => {
  const tenantIds: string[] = []
  const today = platformToday(new Date())
  const send = vi.fn<SesMailer['send']>()
  const createPayment = vi.fn<AsaasAccessPaymentGateway['createPayment']>()
  const cancelPayment = vi.fn<AsaasAccessPaymentGateway['cancelPayment']>()

  async function seedTenant(status: TenantStatus, accessUntil: Date | null, billingExempt = false) {
    const tenant = await prisma.tenant.create({
      data: {
        name: `Conta ${status}`,
        slug: `billing-${randomUUID()}`,
        accountType: 'INDIVIDUAL',
        status,
        accessUntil,
        accessAnchorDay: accessUntil?.getUTCDate() ?? null,
        billingExempt,
      },
    })
    tenantIds.push(tenant.id)
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Dono',
        email: `owner-${randomUUID()}@billing.test`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
        cpf: '529.982.247-25',
      },
    })
    return tenant.id
  }

  function run(authorization = `Bearer ${secret}`) {
    return GET(
      new NextRequest('http://localhost/api/internal/platform/billing', {
        headers: { authorization },
      }),
    )
  }

  const paymentsOf = (tenantId: string) =>
    prisma.tenantAccessPayment.findMany({ where: { tenantId } })
  const tenantOf = (tenantId: string) =>
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })

  beforeAll(() => {
    vi.stubEnv('PLATFORM_BILLING_SECRET', secret)
    vi.stubEnv('ASAAS_ENABLED', 'true')
    vi.stubEnv('ASAAS_API_URL', 'https://api-sandbox.asaas.test')
    vi.stubEnv('ASAAS_API_KEY', 'test-key')
    vi.stubEnv('ASAAS_WEBHOOK_TOKEN', 'test-token')
    vi.stubEnv('NEXTAUTH_URL', 'https://app.ketris.test')
    const own = <T extends { id?: string; tenantId?: string }>(rows: T[]) =>
      rows.filter((row) => tenantIds.includes(row.tenantId ?? row.id ?? ''))
    const findCandidates = PrismaTenantAccessPaymentRepository.prototype.findChargeCandidates
    vi.spyOn(
      PrismaTenantAccessPaymentRepository.prototype,
      'findChargeCandidates',
    ).mockImplementation(async function (this: PrismaTenantAccessPaymentRepository) {
      return own(await findCandidates.call(this))
    })
    const findExpired = PrismaTenantAccessPaymentRepository.prototype.findExpiredPending
    vi.spyOn(
      PrismaTenantAccessPaymentRepository.prototype,
      'findExpiredPending',
    ).mockImplementation(async function (this: PrismaTenantAccessPaymentRepository, day: Date) {
      return own(await findExpired.call(this, day))
    })
    vi.spyOn(PrismaPlatformPlanRepository.prototype, 'findAll').mockResolvedValue([
      {
        accountType: 'INDIVIDUAL',
        monthlyPrice: 49.99,
        includedUnits: 5,
        extraUnitPrice: 0,
        createdAt: updatedAt,
        updatedAt,
        updatedBy: null,
      },
    ])
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'findOrCreateCustomer').mockResolvedValue(
      'cus_billing',
    )
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'createPayment').mockImplementation(createPayment)
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'cancelPayment').mockImplementation(cancelPayment)
    vi.spyOn(AsaasAccessPaymentGateway.prototype, 'paymentState').mockResolvedValue({
      state: 'OPEN',
      paidAt: null,
      paymentMethod: null,
    })
    vi.spyOn(SesMailer.prototype, 'send').mockImplementation(send)
  })

  beforeEach(() => {
    send.mockReset().mockResolvedValue(undefined)
    cancelPayment.mockReset().mockResolvedValue(undefined)
    createPayment.mockReset().mockImplementation(async (input) => {
      const paymentId = `pay_${randomUUID()}`
      return {
        paymentId,
        value: input.value,
        dueDate: input.dueDate,
        url: `https://sandbox.asaas.test/i/${paymentId}`,
      }
    })
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('rejects a request without the secret and changes nothing', async () => {
    const tenantId = await seedTenant('ACTIVE', shiftDays(today, 3))

    expect((await run('Bearer errado')).status).toBe(401)
    expect(await paymentsOf(tenantId)).toEqual([])
    expect(createPayment).not.toHaveBeenCalled()
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'CANCELED' } })
  })

  it('creates the monthly charge once, sends one email and issues no invoice', async () => {
    const dueDate = shiftDays(today, 3)
    const tenantId = await seedTenant('ACTIVE', dueDate)

    const first = await run()

    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ chargesCreated: 1, emailsSent: 1 })
    const [payment] = await paymentsOf(tenantId)
    expect(payment).toMatchObject({ status: 'PENDING', gatewayCustomerId: 'cus_billing', dueDate })
    expect(payment.value.toNumber()).toBe(49.99)
    expect(createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: dueDate.toISOString().slice(0, 10), tenantId }),
    )
    expect(send).toHaveBeenCalledTimes(1)

    const second = await run()

    expect(await second.json()).toMatchObject({ chargesCreated: 0, emailsSent: 0 })
    expect(await paymentsOf(tenantId)).toHaveLength(1)
    expect(send).toHaveBeenCalledTimes(1)
    expect(await prisma.platformInvoice.count({ where: { tenantId } })).toBe(0)
    expect((await tenantOf(tenantId)).status).toBe('ACTIVE')
  })

  it('cancels the unpaid charge the day after the due date and keeps the tenant ACTIVE', async () => {
    const dueDate = shiftDays(today, -1)
    const tenantId = await seedTenant('ACTIVE', dueDate)
    await prisma.tenantAccessPayment.create({
      data: {
        tenantId,
        gatewayPaymentId: `pay_${randomUUID()}`,
        gatewayCustomerId: 'cus_billing',
        value: 49.99,
        dueDate,
      },
    })

    const response = await run()

    expect(await response.json()).toMatchObject({ chargesCreated: 0, chargesCanceled: 1 })
    const [payment] = await paymentsOf(tenantId)
    expect(payment.status).toBe('CANCELED')
    expect(cancelPayment).toHaveBeenCalledWith(payment.gatewayPaymentId)
    expect((await tenantOf(tenantId)).status).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(0)
  })

  it('does not charge exempt or suspended accounts', async () => {
    const exempt = await seedTenant('ACTIVE', shiftDays(today, 2), true)
    const suspended = await seedTenant('SUSPENDED', shiftDays(today, 2))

    expect((await run()).status).toBe(200)

    expect(await paymentsOf(exempt)).toEqual([])
    expect(await paymentsOf(suspended)).toEqual([])
  })
})
