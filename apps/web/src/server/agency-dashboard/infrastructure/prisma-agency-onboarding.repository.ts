import { prisma } from '@server/db/prisma'

import type { AgencyOnboardingRepository } from '../application/ports/agency-onboarding-repository.port'
import type {
  AgencyOnboardingDismissalInput,
  AgencyOnboardingProgress,
  TenantAccountType,
} from '../types/agency-onboarding'

export class PrismaAgencyOnboardingRepository implements AgencyOnboardingRepository {
  async findTenantAccountType(tenantId: string): Promise<TenantAccountType | null> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { accountType: true },
    })

    return tenant?.accountType ?? null
  }

  async getProgress(tenantId: string): Promise<AgencyOnboardingProgress> {
    const [publishedProfile, teamMember, property, contract] = await Promise.all([
      prisma.agencyPublicProfile.findFirst({
        where: { tenantId, status: 'PUBLISHED' },
        select: { id: true },
      }),
      prisma.user.findFirst({
        where: {
          tenantId,
          role: 'AGENT',
          active: true,
          OR: [{ membershipApprovedAt: { not: null } }, { teamInvitation: { isNot: null } }],
        },
        select: { id: true },
      }),
      prisma.property.findFirst({ where: { tenantId }, select: { id: true } }),
      prisma.contract.findFirst({
        where: { tenantId, status: { not: 'CANCELED' } },
        select: { id: true },
      }),
    ])

    return {
      publishedProfile: publishedProfile !== null,
      teamMember: teamMember !== null,
      property: property !== null,
      contract: contract !== null,
    }
  }

  async isDismissed(tenantId: string): Promise<boolean> {
    const onboarding = await prisma.agencyOnboarding.findUnique({
      where: { tenantId },
      select: { dismissedAt: true },
    })

    return onboarding?.dismissedAt != null
  }

  async dismiss(input: AgencyOnboardingDismissalInput): Promise<void> {
    await prisma.agencyOnboarding.createMany({
      data: [
        {
          tenantId: input.tenantId,
          dismissedAt: input.dismissedAt,
          dismissedById: input.dismissedById,
        },
      ],
      skipDuplicates: true,
    })
  }
}
