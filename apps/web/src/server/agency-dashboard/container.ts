import 'server-only'

import { financialContainer } from '@server/financial/public/financial-container'

import { DismissAgencyOnboardingUseCase } from './application/use-cases/dismiss-agency-onboarding.use-case'
import { GetAgencyOnboardingUseCase } from './application/use-cases/get-agency-onboarding.use-case'
import { GetAgencyOverviewUseCase } from './application/use-cases/get-agency-overview.use-case'
import { PrismaAgencyOnboardingRepository } from './infrastructure/prisma-agency-onboarding.repository'
import { PrismaAgencyOverviewRepository } from './infrastructure/prisma-agency-overview.repository'

const agencyOverviewRepository = new PrismaAgencyOverviewRepository()
const agencyOnboardingRepository = new PrismaAgencyOnboardingRepository()

export const agencyDashboardContainer = {
  getAgencyOverviewUseCase: new GetAgencyOverviewUseCase(
    agencyOverviewRepository,
    financialContainer.getFinancialSummaryUseCase,
  ),
  getAgencyOnboardingUseCase: new GetAgencyOnboardingUseCase(agencyOnboardingRepository),
  dismissAgencyOnboardingUseCase: new DismissAgencyOnboardingUseCase(agencyOnboardingRepository),
}
