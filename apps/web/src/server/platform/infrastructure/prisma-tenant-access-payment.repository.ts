import type { TenantAccessPayment as PrismaTenantAccessPayment } from '@prisma/client'

import { prisma } from '@server/db/prisma'
import { uniqueViolation } from '@server/shared/prisma-unique-violation'
import { digitsOnly } from '@shared/lib/utils/digits'

import { extendPaidAccess, platformToday, type PaidAccessPeriod } from '../domain/prepaid-access'

import type {
  AccessChargeCandidate,
  AccessPaymentCreation,
  AccessPayer,
  StoredAccessPayment,
  TenantAccessPaymentRepository,
} from '../application/ports/tenant-access-payment-repository.port'

const ONE_PENDING_INDEX = 'tenant_access_payments_one_pending'

function toStoredPayment(row: PrismaTenantAccessPayment): StoredAccessPayment {
  return {
    gatewayPaymentId: row.gatewayPaymentId,
    tenantId: row.tenantId,
    gatewayCustomerId: row.gatewayCustomerId,
    value: row.value.toNumber(),
    status: row.status,
    dueDate: row.dueDate,
    createdAt: row.createdAt,
  }
}

function isOnePendingViolation(target: string | null): boolean {
  if (target === null) return false
  return target.replaceAll('"', '') === 'tenantId' || target.includes(ONE_PENDING_INDEX)
}

export class PrismaTenantAccessPaymentRepository implements TenantAccessPaymentRepository {
  async findPending(tenantId: string): Promise<StoredAccessPayment | null> {
    const row = await prisma.tenantAccessPayment.findFirst({
      where: { tenantId, status: 'PENDING' },
    })
    return row ? toStoredPayment(row) : null
  }

  async findByGatewayPaymentId(gatewayPaymentId: string): Promise<StoredAccessPayment | null> {
    const row = await prisma.tenantAccessPayment.findUnique({ where: { gatewayPaymentId } })
    return row ? toStoredPayment(row) : null
  }

  async findPayer(tenantId: string): Promise<AccessPayer | null> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        cnpj: true,
        users: {
          where: { role: 'OWNER', active: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { email: true, cpf: true, cnpj: true, locale: true },
        },
      },
    })
    if (!tenant) return null
    const [owner] = tenant.users
    if (!owner) return null

    const document = [tenant.cnpj, owner.cnpj, owner.cpf]
      .map((value) => (value ? digitsOnly(value) : ''))
      .find((value) => value.length > 0)

    return {
      name: tenant.name,
      email: owner.email || null,
      cpfCnpj: document ?? null,
      locale: owner.locale,
    }
  }

  async findCustomerId(tenantId: string): Promise<string | null> {
    const row = await prisma.tenantAccessPayment.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: { gatewayCustomerId: true },
    })
    return row?.gatewayCustomerId ?? null
  }

  async create(
    payment: Omit<StoredAccessPayment, 'status' | 'createdAt'>,
  ): Promise<AccessPaymentCreation> {
    try {
      await prisma.tenantAccessPayment.create({ data: payment })
      return 'CREATED'
    } catch (error) {
      if (isOnePendingViolation(uniqueViolation(error))) return 'ALREADY_PENDING'
      throw error
    }
  }

  async cancel(gatewayPaymentId: string): Promise<void> {
    await prisma.tenantAccessPayment.updateMany({
      where: { gatewayPaymentId, status: 'PENDING' },
      data: { status: 'CANCELED' },
    })
  }

  async findChargeCandidates(): Promise<AccessChargeCandidate[]> {
    return prisma.tenant.findMany({
      where: { status: { in: ['ACTIVE', 'TRIAL'] } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        slug: true,
        accountType: true,
        status: true,
        accessUntil: true,
        trialEndsAt: true,
        billingExempt: true,
      },
    })
  }

  async findExpiredPending(today: Date): Promise<StoredAccessPayment[]> {
    const rows = await prisma.tenantAccessPayment.findMany({
      where: {
        status: 'PENDING',
        OR: [{ dueDate: { lt: today } }, { dueDate: null, createdAt: { lt: today } }],
      },
      orderBy: { createdAt: 'asc' },
    })
    return rows.map(toStoredPayment)
  }

  async markPaid(input: {
    gatewayPaymentId: string
    paidAt: Date
    paymentMethod: string | null
  }): Promise<PaidAccessPeriod | null> {
    return prisma.$transaction(async (transaction) => {
      const payment = await transaction.tenantAccessPayment.findUnique({
        where: { gatewayPaymentId: input.gatewayPaymentId },
        select: { tenantId: true },
      })
      if (!payment) return null

      await transaction.$queryRaw`SELECT id FROM tenants WHERE id = ${payment.tenantId} FOR UPDATE`

      const claimed = await transaction.tenantAccessPayment.updateMany({
        where: {
          gatewayPaymentId: input.gatewayPaymentId,
          status: { in: ['PENDING', 'CANCELED'] },
        },
        data: { status: 'PAID', paidAt: input.paidAt, paymentMethod: input.paymentMethod },
      })
      if (claimed.count === 0) return null

      const tenant = await transaction.tenant.findUniqueOrThrow({
        where: { id: payment.tenantId },
        select: { status: true, accessUntil: true, accessAnchorDay: true, trialEndsAt: true },
      })
      const period = extendPaidAccess({
        today: platformToday(input.paidAt),
        accessUntil: tenant.accessUntil,
        accessAnchorDay: tenant.accessAnchorDay,
        trialEndsAt: tenant.trialEndsAt,
        status: tenant.status,
      })

      await transaction.tenant.update({
        where: { id: payment.tenantId },
        data: {
          accessUntil: period.accessUntil,
          accessAnchorDay: period.accessAnchorDay,
          ...(tenant.status === 'TRIAL' ? { status: 'ACTIVE' } : {}),
        },
      })
      if (tenant.status === 'TRIAL')
        await transaction.tenantStatusChange.create({
          data: {
            tenantId: payment.tenantId,
            fromStatus: 'TRIAL',
            toStatus: 'ACTIVE',
            changedAt: input.paidAt,
          },
        })
      await transaction.tenantAccessPayment.update({
        where: { gatewayPaymentId: input.gatewayPaymentId },
        data: { accessUntil: period.accessUntil },
      })

      return period
    })
  }
}
