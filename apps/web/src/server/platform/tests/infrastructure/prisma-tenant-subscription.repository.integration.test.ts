import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaTenantSubscriptionRepository } from '../../infrastructure/prisma-tenant-subscription.repository'

const paidAt = new Date('2026-12-19T12:00:00.000Z')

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

  it('activates once and ignores the resent payment', async () => {
    await expect(repository.activate(tenantId, paidAt)).resolves.toBe(true)
    await expect(repository.activate(tenantId, paidAt)).resolves.toBe(false)

    expect(await tenantStatus()).toBe('ACTIVE')
    expect(await prisma.tenantStatusChange.count({ where: { tenantId } })).toBe(1)
  })

  it('activates a paid account again after it went back to the trial', async () => {
    await repository.activate(tenantId, paidAt)
    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'TRIAL' } })

    await expect(repository.activate(tenantId, paidAt)).resolves.toBe(true)

    expect(await tenantStatus()).toBe('ACTIVE')
  })

  it.each(['SUSPENDED', 'CANCELED'] as const)('keeps a %s account as it is', async (status) => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { status } })

    await repository.activate(tenantId, paidAt)

    expect(await tenantStatus()).toBe(status)
  })

  it('replaces the stored subscription and waits for its payment', async () => {
    await repository.activate(tenantId, paidAt)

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
