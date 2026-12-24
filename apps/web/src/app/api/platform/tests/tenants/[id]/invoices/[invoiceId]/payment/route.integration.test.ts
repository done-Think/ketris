import { randomUUID } from 'node:crypto'

import type { PlatformAdminRole, TenantStatus } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { POST } from '../../../../../../tenants/[id]/invoices/[invoiceId]/payment/route'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('POST /api/platform/tenants/[id]/invoices/[invoiceId]/payment (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  const tenantIds: string[] = []
  const adminIds: string[] = []
  const tokens = {} as Record<PlatformAdminRole, string>

  beforeAll(async () => {
    for (const role of ['ADMIN', 'ADMIN_AGENT', 'AGENT'] as const) {
      const admin = await prisma.platformAdmin.create({
        data: {
          name: `Admin ${role}`,
          email: `pagamento-${randomUUID()}@ketris.dev`,
          passwordHash: 'hash-fake',
          role,
        },
      })
      adminIds.push(admin.id)
      tokens[role] = await tokenService.sign({
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role,
        active: true,
      })
    }
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.platformAdmin.deleteMany({ where: { id: { in: adminIds } } })
    await prisma.$disconnect()
  })

  async function seedAccount(status: TenantStatus, suspensionReason?: 'NONPAYMENT') {
    const tenant = await prisma.tenant.create({
      data: { name: 'Conta Fatura', slug: `fatura-${randomUUID()}`, status },
    })
    tenantIds.push(tenant.id)
    if (status === 'SUSPENDED')
      await prisma.tenantStatusChange.create({
        data: {
          tenantId: tenant.id,
          fromStatus: 'ACTIVE',
          toStatus: 'SUSPENDED',
          reason: suspensionReason ?? null,
        },
      })
    const invoice = await prisma.platformInvoice.create({
      data: {
        tenantId: tenant.id,
        referenceMonth: new Date(Date.UTC(2026, 10, 1)),
        dueDate: new Date(Date.now() - 30 * DAY_IN_MS),
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: 199.99,
        extraAmount: 0,
        total: 199.99,
      },
    })

    return { tenantId: tenant.id, invoiceId: invoice.id }
  }

  function pay(tenantId: string, invoiceId: string, token = tokens.ADMIN) {
    return POST(
      new NextRequest(
        `http://localhost/api/platform/tenants/${tenantId}/invoices/${invoiceId}/payment`,
        { method: 'POST', headers: { authorization: `Bearer ${token}` } },
      ),
      { params: Promise.resolve({ id: tenantId, invoiceId }) },
    )
  }

  const statusOf = async (id: string) =>
    (await prisma.tenant.findUniqueOrThrow({ where: { id } })).status

  it('records the payment and reactivates the account suspended for nonpayment', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED', 'NONPAYMENT')

    const response = await pay(tenantId, invoiceId)

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.invoice).toMatchObject({
      id: invoiceId,
      status: 'PAID',
      overdue: false,
      paidByName: 'Admin ADMIN',
      total: 199.99,
    })
    expect(body.tenant).toMatchObject({ id: tenantId, status: 'ACTIVE' })
    expect(await statusOf(tenantId)).toBe('ACTIVE')
    expect(
      await prisma.tenantStatusChange.findFirst({
        where: { tenantId, toStatus: 'ACTIVE' },
        select: { reason: true, changedById: true },
      }),
    ).toEqual({ reason: 'PAYMENT_RECEIVED', changedById: adminIds[0] })
  })

  it('does not undo a manual suspension', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')

    expect((await pay(tenantId, invoiceId)).status).toBe(200)
    expect(await statusOf(tenantId)).toBe('SUSPENDED')
  })

  it('refuses to pay twice', async () => {
    const { tenantId, invoiceId } = await seedAccount('ACTIVE')

    expect((await pay(tenantId, invoiceId)).status).toBe(200)
    const again = await pay(tenantId, invoiceId)

    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('PLATFORM_INVOICE_ALREADY_PAID')
  })

  it('does not pay the invoice of another tenant through an unrelated tenant path', async () => {
    const own = await seedAccount('ACTIVE')
    const other = await seedAccount('ACTIVE')

    const response = await pay(own.tenantId, other.invoiceId)

    expect(response.status).toBe(404)
    expect((await response.json()).error.code).toBe('PLATFORM_INVOICE_NOT_FOUND')
    expect(
      (await prisma.platformInvoice.findUniqueOrThrow({ where: { id: other.invoiceId } })).status,
    ).toBe('OPEN')
  })

  it.each(['ADMIN_AGENT', 'AGENT'] as const)('responds 403 for %s', async (role) => {
    const { tenantId, invoiceId } = await seedAccount('ACTIVE')

    const response = await pay(tenantId, invoiceId, tokens[role])

    expect(response.status).toBe(403)
    expect(
      (await prisma.platformInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).status,
    ).toBe('OPEN')
  })
})
