import { prisma } from '@server/db/prisma'

import type { LateFeeSettingsRepository } from '../application/ports/late-fee-settings-repository.port'
import type { LateFeeSettings, LateFeeSettingsWrite } from '../types/late-fee-settings'
import { toLateFeeSettings } from './late-fee-settings-mapper'

export class PrismaLateFeeSettingsRepository implements LateFeeSettingsRepository {
  async find(tenantId: string): Promise<LateFeeSettings | null> {
    const row = await prisma.agencyLateFeeSettings.findUnique({ where: { tenantId } })
    return row ? toLateFeeSettings(row) : null
  }

  async save(settings: LateFeeSettingsWrite): Promise<LateFeeSettings> {
    const values = {
      lateFeeRate: settings.lateFeeRate,
      monthlyInterestRate: settings.monthlyInterestRate,
      updatedById: settings.updatedById,
    }
    const row = await prisma.agencyLateFeeSettings.upsert({
      where: { tenantId: settings.tenantId },
      create: { tenantId: settings.tenantId, ...values },
      update: values,
    })
    return toLateFeeSettings(row)
  }
}
