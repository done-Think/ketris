import { prisma } from '@server/db/prisma'

import type { PlatformSubscriptionRepository } from '../application/ports/platform-subscription-repository.port'
import type { NewPlatformInvoice, TrialTenant } from '../types/platform-invoice'
import { toDomainPlatformTenant } from './prisma-platform-tenant.repository'

export class PrismaPlatformSubscriptionRepository implements PlatformSubscriptionRepository {
  async findTrialsEndingBy(limit: Date): Promise<TrialTenant[]> {
    const tenants = await prisma.tenant.findMany({
      where: { status: 'TRIAL', trialEndsAt: { lte: limit } },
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
}
