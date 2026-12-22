import { randomUUID } from 'node:crypto'

import type { PlatformInvoiceStatus, TenantStatus } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'

import { MarkPlatformInvoicePaidUseCase } from '../../application/use-cases/mark-platform-invoice-paid.use-case'
import { PrismaPlatformSubscriptionRepository } from '../../infrastructure/prisma-platform-subscription.repository'
import { PrismaPlatformTenantRepository } from '../../infrastructure/prisma-platform-tenant.repository'
import type { TenantAccountUpdate } from '../../types/platform-tenant-repository'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('PrismaPlatformSubscriptionRepository: suspension for nonpayment (integration)', () => {
  const repository = new PrismaPlatformSubscriptionRepository()
  const tenantIds: string[] = []
  const cutoff = new Date(Date.now() - 10 * DAY_IN_MS)
  const statusChange = {
    fromStatus: 'ACTIVE',
    toStatus: 'SUSPENDED',
    changedAt: new Date(),
    changedById: null,
    reason: 'NONPAYMENT',
  } as const

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
  })

  async function seedOverdueAccount(invoiceStatus: PlatformInvoiceStatus) {
    const tenant = await prisma.tenant.create({
      data: { name: 'Conta Atrasada', slug: `repo-suspensao-${randomUUID()}`, status: 'ACTIVE' },
    })
    tenantIds.push(tenant.id)
    await prisma.platformInvoice.create({
      data: {
        tenantId: tenant.id,
        referenceMonth: new Date(Date.UTC(2026, 9, 1)),
        dueDate: new Date(Date.now() - 30 * DAY_IN_MS),
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: 199.99,
        extraAmount: 0,
        total: 199.99,
        status: invoiceStatus,
      },
    })

    return tenant.id
  }

  const statusOf = async (tenantId: string) =>
    (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status

  it('suspends the account with an overdue invoice and writes the history in the same transaction', async () => {
    const tenantId = await seedOverdueAccount('OPEN')

    const suspended = await repository.suspendForNonpayment(tenantId, cutoff, statusChange)

    expect(suspended).toMatchObject({ id: tenantId, status: 'SUSPENDED' })
    expect(await statusOf(tenantId)).toBe('SUSPENDED')
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId },
        select: { toStatus: true, reason: true },
      }),
    ).toEqual([{ toStatus: 'SUSPENDED', reason: 'NONPAYMENT' }])
  })

  it('does not suspend an account that became billing exempt after the billing run read it', async () => {
    const tenantId = await seedOverdueAccount('OPEN')
    await prisma.tenant.update({ where: { id: tenantId }, data: { billingExempt: true } })

    expect(await repository.suspendForNonpayment(tenantId, cutoff, statusChange)).toBeNull()
    expect(await statusOf(tenantId)).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(0)
  })

  it('does not suspend or write history when the invoice was paid after the billing run read it', async () => {
    const tenantId = await seedOverdueAccount('PAID')

    expect(await repository.suspendForNonpayment(tenantId, cutoff, statusChange)).toBeNull()
    expect(await statusOf(tenantId)).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(0)
  })
})

describe('PrismaPlatformSubscriptionRepository: delinquency (integration)', () => {
  const repository = new PrismaPlatformSubscriptionRepository()
  const cutoff = new Date(Date.UTC(2001, 0, 10))
  const daysFromCutoff = (days: number) => new Date(cutoff.getTime() + days * DAY_IN_MS)
  let tenantId: string

  afterAll(async () => {
    if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  })

  it('sums only the open overdue invoices and counts each account once', async () => {
    const before = await repository.summarizeOpenInvoicesDueBefore(cutoff)

    const tenant = await prisma.tenant.create({
      data: { name: 'Conta Inadimplente', slug: `repo-inadimplencia-${randomUUID()}` },
    })
    tenantId = tenant.id
    const invoices: [number, number, PlatformInvoiceStatus, number][] = [
      [0, -40, 'OPEN', 199.99],
      [1, -10, 'OPEN', 39.9],
      [2, -20, 'PAID', 500],
      [3, 0, 'OPEN', 700],
      [4, 5, 'OPEN', 900],
    ]
    await prisma.platformInvoice.createMany({
      data: invoices.map(([month, dueInDays, status, total]) => ({
        tenantId: tenant.id,
        referenceMonth: new Date(Date.UTC(2000, month, 1)),
        dueDate: daysFromCutoff(dueInDays),
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: total,
        extraAmount: 0,
        total,
        status,
      })),
    })

    const after = await repository.summarizeOpenInvoicesDueBefore(cutoff)

    expect(after.accounts - before.accounts).toBe(1)
    expect(Math.round((after.amount - before.amount) * 100)).toBe(23989)
  })
})

describe('PrismaPlatformSubscriptionRepository: invoice payment (integration)', () => {
  const repository = new PrismaPlatformSubscriptionRepository()
  const tenantIds: string[] = []
  let admin: { id: string; name: string }

  beforeAll(async () => {
    admin = await prisma.platformAdmin.create({
      data: {
        name: 'Admin Pagamento',
        email: `repo-pagamento-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
      },
      select: { id: true, name: true },
    })
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.platformAdmin.delete({ where: { id: admin.id } })
    await prisma.$disconnect()
  })

  async function seedAccount(status: TenantStatus = 'ACTIVE', dueInDays = -30) {
    const tenant = await prisma.tenant.create({
      data: { name: 'Conta Repo', slug: `repo-fatura-${randomUUID()}`, status },
    })
    tenantIds.push(tenant.id)
    const invoice = await prisma.platformInvoice.create({
      data: {
        tenantId: tenant.id,
        referenceMonth: new Date(Date.UTC(2026, 10, 1)),
        dueDate: new Date(Date.now() + dueInDays * DAY_IN_MS),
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

  async function seedInvoice(tenantId: string, dueInDays: number, referenceMonth: number) {
    const invoice = await prisma.platformInvoice.create({
      data: {
        tenantId,
        referenceMonth: new Date(Date.UTC(2026, referenceMonth, 1)),
        dueDate: new Date(Date.now() + dueInDays * DAY_IN_MS),
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: 199.99,
        extraAmount: 0,
        total: 199.99,
      },
    })

    return invoice.id
  }

  const payment = () => ({ paidAt: new Date(), paidById: admin.id, paidByName: admin.name })

  const statusChange = {
    fromStatus: 'SUSPENDED',
    toStatus: 'ACTIVE',
    changedAt: new Date(),
    changedById: null,
    reason: 'PAYMENT_RECEIVED',
  } as const
  const reactivation: TenantAccountUpdate = {
    expected: { accountType: 'AGENCY', status: 'SUSPENDED', billingExempt: false },
    account: { accountType: 'AGENCY', status: 'ACTIVE', canceledAt: null, billingExempt: false },
    statusChange,
    billingExemptChange: null,
  }
  const overdueCutoff = new Date(Date.now() - 10 * DAY_IN_MS)
  const reactivate = (update: TenantAccountUpdate | null = reactivation) => ({
    overdueCutoff,
    decide: vi.fn().mockReturnValue(update),
  })

  it('does not pay the invoice of B through the path of A or change the accounts', async () => {
    const accountA = await seedAccount('SUSPENDED')
    const accountB = await seedAccount('SUSPENDED')

    const result = await repository.markInvoicePaid(
      accountA.tenantId,
      accountB.invoiceId,
      payment(),
      reactivate(),
    )

    expect(result).toBeNull()
    expect(
      await prisma.platformInvoice.findUniqueOrThrow({ where: { id: accountB.invoiceId } }),
    ).toMatchObject({ status: 'OPEN', paidAt: null, paidById: null })
    for (const tenantId of [accountA.tenantId, accountB.tenantId]) {
      expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status).toBe(
        'SUSPENDED',
      )
      expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(0)
    }
  })

  it('pays and reactivates in the same transaction', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')

    const result = await repository.markInvoicePaid(tenantId, invoiceId, payment(), reactivate())

    expect(result?.invoice).toMatchObject({ id: invoiceId, status: 'PAID' })
    expect(result?.tenant).toMatchObject({ id: tenantId, status: 'ACTIVE' })
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId },
        select: { toStatus: true, reason: true },
      }),
    ).toEqual([{ toStatus: 'ACTIVE', reason: 'PAYMENT_RECEIVED' }])
  })

  it('rolls back the payment when the reactivation fails midway', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')

    await expect(
      repository.markInvoicePaid(
        tenantId,
        invoiceId,
        payment(),
        reactivate({
          ...reactivation,
          statusChange: { ...statusChange, changedById: `inexistente-${randomUUID()}` },
        }),
      ),
    ).rejects.toThrow()

    expect(
      (await prisma.platformInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).status,
    ).toBe('OPEN')
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status).toBe(
      'SUSPENDED',
    )
  })

  it('decides the reactivation from the own account overdue invoices only, without the paid one', async () => {
    const own = await seedAccount('SUSPENDED')
    await seedAccount('SUSPENDED')
    const first = reactivate(null)

    await repository.markInvoicePaid(own.tenantId, own.invoiceId, payment(), first)

    expect(first.decide).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant: expect.objectContaining({ id: own.tenantId, status: 'SUSPENDED' }),
        latestStatusChange: null,
        hasOverdueInvoice: false,
      }),
    )
    await seedInvoice(own.tenantId, -60, 9)
    const second = await seedInvoice(own.tenantId, -45, 8)
    const next = reactivate(null)
    await repository.markInvoicePaid(own.tenantId, second, payment(), next)

    expect(next.decide).toHaveBeenCalledWith(expect.objectContaining({ hasOverdueInvoice: true }))
  })

  it('reactivates the account when two overdue invoices are paid at the same time', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')
    const other = await seedInvoice(tenantId, -45, 9)
    await prisma.tenantStatusChange.create({
      data: {
        tenantId,
        fromStatus: 'ACTIVE',
        toStatus: 'SUSPENDED',
        changedAt: new Date(Date.now() - DAY_IN_MS),
        reason: 'NONPAYMENT',
      },
    })
    const useCase = new MarkPlatformInvoicePaidUseCase(
      new PrismaPlatformTenantRepository(),
      repository,
    )

    await Promise.all(
      [invoiceId, other].map((id) => useCase.execute({ tenantId, invoiceId: id, actor: admin })),
    )

    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status).toBe(
      'ACTIVE',
    )
    expect(
      await prisma.tenantStatusChange.count({ where: { tenantId, reason: 'PAYMENT_RECEIVED' } }),
    ).toBe(1)
  })
})
