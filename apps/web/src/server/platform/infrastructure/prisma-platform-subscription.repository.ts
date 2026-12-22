import type { PlatformInvoice as PrismaPlatformInvoice } from '@prisma/client'

import { prisma } from '@server/db/prisma'

import type { PlatformSubscriptionRepository } from '../application/ports/platform-subscription-repository.port'
import type {
  Delinquency,
  InvoicePayment,
  InvoiceReactivationRule,
  MarkPlatformInvoicePaidResult,
  NewPlatformInvoice,
  PlatformInvoice,
  TrialTenant,
} from '../types/platform-invoice'
import type { PlatformTenant } from '../types/platform-tenant'
import type { NewTenantStatusChange } from '../types/platform-tenant-repository'
import {
  applyTenantAccountUpdate,
  toDomainPlatformTenant,
} from './prisma-platform-tenant.repository'

function toDomainPlatformInvoice(invoice: PrismaPlatformInvoice): PlatformInvoice {
  return {
    id: invoice.id,
    tenantId: invoice.tenantId,
    referenceMonth: invoice.referenceMonth,
    dueDate: invoice.dueDate,
    accountType: invoice.accountType,
    usage: invoice.usage,
    includedUnits: invoice.includedUnits,
    extraUnits: invoice.extraUnits,
    basePrice: invoice.basePrice.toNumber(),
    extraAmount: invoice.extraAmount.toNumber(),
    total: invoice.total.toNumber(),
    status: invoice.status,
    paidAt: invoice.paidAt,
    paidByName: invoice.paidByName,
    createdAt: invoice.createdAt,
  }
}

export class PrismaPlatformSubscriptionRepository implements PlatformSubscriptionRepository {
  async findTrialsEndingBetween(since: Date, limit: Date): Promise<TrialTenant[]> {
    const tenants = await prisma.tenant.findMany({
      where: { status: 'TRIAL', trialEndsAt: { gte: since, lte: limit } },
      orderBy: [{ trialEndsAt: 'asc' }, { id: 'asc' }],
    })

    return tenants.flatMap((tenant) =>
      tenant.trialEndsAt
        ? [{ ...toDomainPlatformTenant(tenant), trialEndsAt: tenant.trialEndsAt }]
        : [],
    )
  }

  async findBilledTenantIds(referenceMonth: Date): Promise<Set<string>> {
    const invoices = await prisma.platformInvoice.findMany({
      where: { referenceMonth },
      select: { tenantId: true },
    })

    return new Set(invoices.map((invoice) => invoice.tenantId))
  }

  async createInvoices(invoices: NewPlatformInvoice[]): Promise<number> {
    if (invoices.length === 0) return 0
    const { count } = await prisma.platformInvoice.createMany({
      data: invoices,
      skipDuplicates: true,
    })

    return count
  }

  async findTenantIdsWithOpenInvoicesDueBefore(cutoff: Date): Promise<Set<string>> {
    const invoices = await prisma.platformInvoice.findMany({
      where: { status: 'OPEN', dueDate: { lt: cutoff } },
      distinct: ['tenantId'],
      select: { tenantId: true },
    })

    return new Set(invoices.map((invoice) => invoice.tenantId))
  }

  async suspendForNonpayment(
    tenantId: string,
    cutoff: Date,
    statusChange: NewTenantStatusChange,
  ): Promise<PlatformTenant | null> {
    return prisma.$transaction(async (transaction) => {
      const { count } = await transaction.tenant.updateMany({
        where: {
          id: tenantId,
          status: 'ACTIVE',
          billingExempt: false,
          platformInvoices: { some: { status: 'OPEN', dueDate: { lt: cutoff } } },
        },
        data: { status: 'SUSPENDED' },
      })
      if (count === 0) return null
      await transaction.tenantStatusChange.create({ data: { tenantId, ...statusChange } })

      return toDomainPlatformTenant(
        await transaction.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
      )
    })
  }

  async findInvoice(tenantId: string, invoiceId: string): Promise<PlatformInvoice | null> {
    const invoice = await prisma.platformInvoice.findFirst({ where: { id: invoiceId, tenantId } })

    return invoice ? toDomainPlatformInvoice(invoice) : null
  }

  async markInvoicePaid(
    tenantId: string,
    invoiceId: string,
    payment: InvoicePayment,
    reactivation: InvoiceReactivationRule,
  ): Promise<MarkPlatformInvoicePaidResult | null> {
    return prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "tenants" WHERE "id" = ${tenantId} FOR UPDATE`
      const { count } = await transaction.platformInvoice.updateMany({
        where: { id: invoiceId, tenantId, status: 'OPEN' },
        data: { status: 'PAID', ...payment },
      })
      if (count === 0) return null
      const invoice = await transaction.platformInvoice.findFirstOrThrow({
        where: { id: invoiceId, tenantId },
      })
      const tenant = toDomainPlatformTenant(
        await transaction.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
      )
      const latestStatusChange = await transaction.tenantStatusChange.findFirst({
        where: { tenantId },
        orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
        select: { toStatus: true, reason: true },
      })
      const overdueInvoice = await transaction.platformInvoice.findFirst({
        where: { tenantId, status: 'OPEN', dueDate: { lt: reactivation.overdueCutoff } },
        select: { id: true },
      })
      const update = reactivation.decide({
        tenant,
        latestStatusChange,
        hasOverdueInvoice: overdueInvoice !== null,
      })
      const reactivated = update
        ? await applyTenantAccountUpdate(transaction, tenantId, update)
        : null

      return { invoice: toDomainPlatformInvoice(invoice), tenant: reactivated ?? tenant }
    })
  }

  async summarizeOpenInvoicesDueBefore(cutoff: Date): Promise<Delinquency> {
    const rows = await prisma.platformInvoice.groupBy({
      by: ['tenantId'],
      where: { status: 'OPEN', dueDate: { lt: cutoff } },
      _sum: { total: true },
    })

    return {
      accounts: rows.length,
      amount:
        rows.reduce(
          (cents, row) => cents + Math.round((row._sum.total?.toNumber() ?? 0) * 100),
          0,
        ) / 100,
    }
  }

  async findInvoicesByTenant(tenantId: string): Promise<PlatformInvoice[]> {
    const invoices = await prisma.platformInvoice.findMany({
      where: { tenantId },
      orderBy: [{ referenceMonth: 'desc' }, { id: 'asc' }],
    })

    return invoices.map(toDomainPlatformInvoice)
  }
}
