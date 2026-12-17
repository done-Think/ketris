import { prisma } from '@server/db/prisma'
import { findConfiguredLateFeeRates } from '@server/financial/public/late-fee-defaults'

import type { ContractLateFeeDefaults } from '../application/ports/contract-late-fee-defaults.port'

export class PrismaContractLateFeeDefaults implements ContractLateFeeDefaults {
  find(tenantId: string) {
    return findConfiguredLateFeeRates(prisma, tenantId)
  }
}
