import { randomUUID } from 'node:crypto'

import type { PlatformInvoiceStatus } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaPlatformSubscriptionRepository } from '../../infrastructure/prisma-platform-subscription.repository'

const DAY_IN_MS = 24 * 60 * 60 * 1000

describe('PrismaPlatformSubscriptionRepository: suspensão por falta de pagamento (integração)', () => {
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
    await prisma.$disconnect()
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

  it('suspende a conta com fatura vencida e grava o histórico na mesma transação', async () => {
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

  it('não suspende nem grava histórico quando a fatura foi paga depois da leitura da rotina', async () => {
    const tenantId = await seedOverdueAccount('PAID')

    expect(await repository.suspendForNonpayment(tenantId, cutoff, statusChange)).toBeNull()
    expect(await statusOf(tenantId)).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(0)
  })
})
