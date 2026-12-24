import { Prisma, type TenantSubscription as PrismaTenantSubscription } from '@prisma/client'

import { prisma } from '@server/db/prisma'

import { overdueCutoff } from '../domain/platform-invoice'
import { GATEWAY_PAYMENT_PAYER_NAME } from '../domain/tenant-subscription'

import type {
  NewTenantSubscription,
  StoredTenantSubscription,
  SubscriptionPayerRecord,
  TenantSubscriptionRepository,
} from '../application/ports/tenant-subscription-repository.port'

function toStoredSubscription(row: PrismaTenantSubscription): StoredTenantSubscription {
  return {
    tenantId: row.tenantId,
    accountType: row.accountType,
    monthlyPrice: row.monthlyPrice.toNumber(),
    gatewayCustomerId: row.gatewayCustomerId,
    gatewaySubscriptionId: row.gatewaySubscriptionId,
    status: row.status,
    activatedAt: row.activatedAt,
  }
}

export class PrismaTenantSubscriptionRepository implements TenantSubscriptionRepository {
  async findByTenant(tenantId: string): Promise<StoredTenantSubscription | null> {
    const row = await prisma.tenantSubscription.findUnique({ where: { tenantId } })
    return row ? toStoredSubscription(row) : null
  }

  async findByGatewaySubscriptionId(
    gatewaySubscriptionId: string,
  ): Promise<StoredTenantSubscription | null> {
    const row = await prisma.tenantSubscription.findUnique({ where: { gatewaySubscriptionId } })
    return row ? toStoredSubscription(row) : null
  }

  async findPayer(tenantId: string): Promise<SubscriptionPayerRecord | null> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        cnpj: true,
        users: {
          where: { role: 'OWNER', active: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { email: true, cpf: true, cnpj: true },
        },
      },
    })
    if (!tenant) return null
    const [owner] = tenant.users

    return {
      tenantName: tenant.name,
      tenantCnpj: tenant.cnpj,
      ownerEmail: owner?.email ?? null,
      ownerCpf: owner?.cpf ?? null,
      ownerCnpj: owner?.cnpj ?? null,
    }
  }

  async findSubscribedTenantIds(): Promise<Set<string>> {
    const rows = await prisma.tenantSubscription.findMany({
      where: { status: 'ACTIVE' },
      select: { tenantId: true },
    })
    return new Set(rows.map((row) => row.tenantId))
  }

  async create(subscription: NewTenantSubscription): Promise<StoredTenantSubscription | null> {
    try {
      const row = await prisma.tenantSubscription.create({ data: subscription })
      return toStoredSubscription(row)
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        return null
      throw error
    }
  }

  async replace({
    tenantId,
    ...subscription
  }: NewTenantSubscription): Promise<StoredTenantSubscription> {
    const row = await prisma.tenantSubscription.update({
      where: { tenantId },
      data: { ...subscription, status: 'PENDING', activatedAt: null },
    })
    return toStoredSubscription(row)
  }

  async activate(tenantId: string, activatedAt: Date, gatewayPaymentId: string): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const recorded = await transaction.tenantSubscriptionPayment.createMany({
        data: [{ gatewayPaymentId, tenantId, receivedAt: activatedAt }],
        skipDuplicates: true,
      })
      if (recorded.count === 0) return false

      const activated = await transaction.tenantSubscription.updateMany({
        where: { tenantId, status: 'PENDING' },
        data: { status: 'ACTIVE', activatedAt },
      })

      const promoted = await transaction.tenant.updateMany({
        where: { id: tenantId, status: 'TRIAL' },
        data: { status: 'ACTIVE' },
      })
      if (promoted.count > 0)
        await transaction.tenantStatusChange.create({
          data: { tenantId, fromStatus: 'TRIAL', toStatus: 'ACTIVE', changedAt: activatedAt },
        })

      const reactivated = await transaction.tenant.updateMany({
        where: { id: tenantId, status: 'SUSPENDED' },
        data: { status: 'ACTIVE' },
      })
      if (reactivated.count > 0) {
        await transaction.tenantStatusChange.create({
          data: {
            tenantId,
            fromStatus: 'SUSPENDED',
            toStatus: 'ACTIVE',
            reason: 'PAYMENT_RECEIVED',
            changedAt: activatedAt,
          },
        })
        await transaction.platformInvoice.updateMany({
          where: { tenantId, status: 'OPEN', dueDate: { lt: overdueCutoff(activatedAt) } },
          data: {
            status: 'PAID',
            paidAt: activatedAt,
            paidById: null,
            paidByName: GATEWAY_PAYMENT_PAYER_NAME,
          },
        })
      }
      return activated.count > 0 || promoted.count > 0 || reactivated.count > 0
    })
  }
}
