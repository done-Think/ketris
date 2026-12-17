import { loadPlatformBilling } from '../load-platform-billing'
import { overdueCutoff, trialsEndingSoonLimit } from '../../domain/platform-invoice'
import { isBillableTenant } from '../../domain/platform-plan'
import type { PlatformPlanRepository } from '../ports/platform-plan-repository.port'
import type { PlatformSubscriptionRepository } from '../ports/platform-subscription-repository.port'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { PlatformFinance } from '../../types/use-case-inputs'

export class GetPlatformFinanceUseCase {
  constructor(
    private readonly platformTenantRepository: PlatformTenantRepository,
    private readonly platformPlanRepository: PlatformPlanRepository,
    private readonly subscriptions: PlatformSubscriptionRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<PlatformFinance> {
    const referenceDate = this.now()
    const [{ charged, summary }, delinquency, trials] = await Promise.all([
      loadPlatformBilling(
        this.platformTenantRepository,
        this.platformPlanRepository,
        referenceDate,
      ),
      this.subscriptions.summarizeOpenInvoicesDueBefore(overdueCutoff(referenceDate)),
      this.subscriptions.findTrialsEndingBy(trialsEndingSoonLimit(referenceDate)),
    ])

    return {
      referenceDate,
      ...summary,
      accounts: charged
        .filter((tenant) => tenant.monthlyCharge !== null)
        .sort((a, b) => (b.monthlyCharge?.total ?? 0) - (a.monthlyCharge?.total ?? 0)),
      delinquency,
      trialsEndingSoon: trials.filter(
        (trial) => isBillableTenant(trial.slug) && trial.trialEndsAt >= referenceDate,
      ),
    }
  }
}
