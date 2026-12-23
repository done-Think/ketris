import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { RunPlatformBillingUseCase } from '../../application/use-cases/run-platform-billing.use-case'
import { PrismaPlatformPlanRepository } from '../../infrastructure/prisma-platform-plan.repository'
import { PrismaPlatformSubscriptionRepository } from '../../infrastructure/prisma-platform-subscription.repository'
import { PrismaPlatformTenantRepository } from '../../infrastructure/prisma-platform-tenant.repository'
import { PrismaTenantSubscriptionRepository } from '../../infrastructure/prisma-tenant-subscription.repository'

const paidAt = new Date('2026-12-19T12:00:00.000Z')
const newPayment = () => `pay_${randomUUID()}`

describe('PrismaTenantSubscriptionRepository (integration)', () => {
  const repository = new PrismaTenantSubscriptionRepository()
  const tenantIds: string[] = []
  let tenantId: string
  let gatewaySubscriptionId: string

  beforeEach(async () => {
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Conta',
        slug: `subscription-repository-${randomUUID()}`,
        accountType: 'BROKER',
        status: 'TRIAL',
      },
    })
    tenantId = tenant.id
    tenantIds.push(tenantId)
    gatewaySubscriptionId = `sub_${randomUUID()}`
    await repository.create({
      tenantId,
      accountType: 'BROKER',
      monthlyPrice: 99.99,
      gatewayCustomerId: 'cus_1',
      gatewaySubscriptionId,
    })
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  const tenantStatus = async () =>
    (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status

  const invoiceStatuses = async () =>
    (
      await prisma.platformInvoice.findMany({ where: { tenantId }, orderBy: { dueDate: 'asc' } })
    ).map((invoice) => invoice.status)

  const createInvoice = (dueDate: Date) =>
    prisma.platformInvoice.create({
      data: {
        tenantId,
        referenceMonth: new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth() - 1, 1)),
        dueDate,
        accountType: 'BROKER',
        usage: 0,
        includedUnits: 0,
        extraUnits: 0,
        basePrice: 99.99,
        extraAmount: 0,
        total: 99.99,
      },
    })

  it('activates once and ignores the resent payment', async () => {
    const payment = newPayment()
    await expect(repository.activate(tenantId, paidAt, payment)).resolves.toBe(true)
    await expect(repository.activate(tenantId, paidAt, payment)).resolves.toBe(false)

    expect(await tenantStatus()).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(1)
  })

  it('activates a paid account again after it went back to the trial', async () => {
    await repository.activate(tenantId, paidAt, newPayment())
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'TRIAL' } })

    await expect(repository.activate(tenantId, paidAt, newPayment())).resolves.toBe(true)

    expect(await tenantStatus()).toBe('ACTIVE')
  })

  it.each(['BLOCKED', 'CANCELED'] as const)('does not touch a %s account', async (status) => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status } })
    await createInvoice(new Date('2026-12-10T00:00:00.000Z'))

    await repository.activate(tenantId, paidAt, newPayment())

    expect(await tenantStatus()).toBe(status)
    expect(await invoiceStatuses()).toEqual(['OPEN'])
  })

  it('does not reactivate an overdue account with a resent old payment', async () => {
    const oldPayment = newPayment()
    await repository.activate(tenantId, paidAt, oldPayment)
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } })
    await createInvoice(new Date('2026-11-10T00:00:00.000Z'))

    await expect(repository.activate(tenantId, paidAt, oldPayment)).resolves.toBe(false)

    expect(await tenantStatus()).toBe('SUSPENDED')
    expect(await invoiceStatuses()).toEqual(['OPEN'])
  })

  it('reactivates an overdue account and closes its overdue internal invoices', async () => {
    await repository.activate(tenantId, paidAt, newPayment())
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } })
    await createInvoice(new Date('2026-11-10T00:00:00.000Z'))

    await expect(repository.activate(tenantId, paidAt, newPayment())).resolves.toBe(true)

    expect(await tenantStatus()).toBe('ACTIVE')
    const invoice = await prisma.platformInvoice.findFirstOrThrow({ where: { tenantId } })
    expect(invoice).toMatchObject({
      status: 'PAID',
      paidAt,
      paidById: null,
      paidByName: 'Pagamento Asaas',
    })
    const change = await prisma.tenantStatusChange.findFirstOrThrow({
      where: { tenantId, fromStatus: 'SUSPENDED' },
    })
    expect(change).toMatchObject({
      toStatus: 'ACTIVE',
      reason: 'PAYMENT_RECEIVED',
      changedAt: paidAt,
    })
  })

  it('leaves invoices that are not yet due open', async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } })
    await createInvoice(new Date('2026-11-10T00:00:00.000Z'))
    await createInvoice(new Date('2026-12-19T00:00:00.000Z'))

    await repository.activate(tenantId, paidAt, newPayment())

    expect(await invoiceStatuses()).toEqual(['PAID', 'OPEN'])
  })

  it('lets the next billing run keep the reactivated account active', async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } })
    await createInvoice(new Date('2026-11-10T00:00:00.000Z'))
    await repository.activate(tenantId, paidAt, newPayment())

    await new RunPlatformBillingUseCase(
      new PrismaPlatformTenantRepository(),
      new PrismaPlatformPlanRepository(),
      new PrismaPlatformSubscriptionRepository(),
      repository,
      () => true,
      () => paidAt,
    ).execute()

    expect(await tenantStatus()).toBe('ACTIVE')
  })

  it('lists the account as subscribed only after the first Asaas payment', async () => {
    expect((await repository.findSubscribedTenantIds()).has(tenantId)).toBe(false)

    await repository.activate(tenantId, paidAt, newPayment())

    expect((await repository.findSubscribedTenantIds()).has(tenantId)).toBe(true)
  })

  it('does not invoice the account that pays by the Asaas subscription', async () => {
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'ACTIVE', createdAt: new Date('2026-10-01T12:00:00.000Z') },
    })
    await repository.activate(tenantId, new Date('2026-11-05T12:00:00.000Z'), newPayment())

    await new RunPlatformBillingUseCase(
      new PrismaPlatformTenantRepository(),
      new PrismaPlatformPlanRepository(),
      new PrismaPlatformSubscriptionRepository(),
      repository,
      () => true,
      () => paidAt,
    ).execute()

    expect(await prisma.platformInvoice.count({ where: { tenantId } })).toBe(0)
  })

  it('replaces the stored subscription and waits for its payment', async () => {
    await repository.activate(tenantId, paidAt, newPayment())

    const replaced = await repository.replace({
      tenantId,
      accountType: 'AGENCY',
      monthlyPrice: 199.99,
      gatewayCustomerId: 'cus_1',
      gatewaySubscriptionId: `${gatewaySubscriptionId}_new`,
    })

    expect(replaced).toMatchObject({
      accountType: 'AGENCY',
      monthlyPrice: 199.99,
      status: 'PENDING',
      activatedAt: null,
    })
    await expect(repository.findByGatewaySubscriptionId(gatewaySubscriptionId)).resolves.toBeNull()
  })
})
