import { randomUUID } from 'node:crypto'

import type { TenantStatus } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaPlatformSubscriptionRepository } from '../../infrastructure/prisma-platform-subscription.repository'
import type { TenantAccountUpdate } from '../../types/platform-tenant-repository'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('PrismaPlatformSubscriptionRepository: pagamento de fatura (integração)', () => {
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

  const payment = () => ({ paidAt: new Date(), paidById: admin.id, paidByName: admin.name })

  const statusChange = {
    fromStatus: 'SUSPENDED',
    toStatus: 'ACTIVE',
    changedAt: new Date(),
    changedById: null,
    reason: 'PAYMENT_RECEIVED',
  } as const
  const reactivation: TenantAccountUpdate = {
    expected: { accountType: 'AGENCY', status: 'SUSPENDED' },
    account: { accountType: 'AGENCY', status: 'ACTIVE', canceledAt: null },
    statusChange,
  }

  it('não paga a fatura de B pelo caminho de A nem mexe nas contas', async () => {
    const accountA = await seedAccount('SUSPENDED')
    const accountB = await seedAccount('SUSPENDED')

    const result = await repository.markInvoicePaid(
      accountA.tenantId,
      accountB.invoiceId,
      payment(),
      reactivation,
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

  it('paga e reativa na mesma transação', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')

    const result = await repository.markInvoicePaid(tenantId, invoiceId, payment(), reactivation)

    expect(result?.invoice).toMatchObject({ id: invoiceId, status: 'PAID' })
    expect(result?.tenant).toMatchObject({ id: tenantId, status: 'ACTIVE' })
    expect(
      await prisma.tenantStatusChange.findMany({
        where: { tenantId },
        select: { toStatus: true, reason: true },
      }),
    ).toEqual([{ toStatus: 'ACTIVE', reason: 'PAYMENT_RECEIVED' }])
  })

  it('desfaz o pagamento se a reativação falhar no meio', async () => {
    const { tenantId, invoiceId } = await seedAccount('SUSPENDED')

    await expect(
      repository.markInvoicePaid(tenantId, invoiceId, payment(), {
        ...reactivation,
        statusChange: { ...statusChange, changedById: `inexistente-${randomUUID()}` },
      }),
    ).rejects.toThrow()

    expect(
      (await prisma.platformInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).status,
    ).toBe('OPEN')
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status).toBe(
      'SUSPENDED',
    )
  })

  it('procura outra fatura vencida só na própria conta, sem contar a que está sendo paga', async () => {
    const own = await seedAccount('SUSPENDED')
    await seedAccount('SUSPENDED')
    const cutoff = new Date(Date.now() - 10 * DAY_IN_MS)

    expect(await repository.hasOpenInvoiceDueBefore(own.tenantId, cutoff, own.invoiceId)).toBe(
      false,
    )
    await prisma.platformInvoice.create({
      data: {
        tenantId: own.tenantId,
        referenceMonth: new Date(Date.UTC(2026, 9, 1)),
        dueDate: new Date(Date.now() - 60 * DAY_IN_MS),
        accountType: 'AGENCY',
        usage: 3,
        includedUnits: 10,
        extraUnits: 0,
        basePrice: 199.99,
        extraAmount: 0,
        total: 199.99,
      },
    })
    expect(await repository.hasOpenInvoiceDueBefore(own.tenantId, cutoff, own.invoiceId)).toBe(true)
  })
})
