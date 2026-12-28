import { prisma } from '@server/db/prisma'

import type { TenantTrialRepository } from '../application/ports/tenant-trial-repository.port'
import type { TenantTrial } from '../types/tenant-trial'

export class PrismaTenantTrialRepository implements TenantTrialRepository {
  async findTrial(tenantId: string): Promise<TenantTrial | null> {
    return prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { status: true, trialEndsAt: true, accessUntil: true, billingExempt: true },
    })
  }
}
