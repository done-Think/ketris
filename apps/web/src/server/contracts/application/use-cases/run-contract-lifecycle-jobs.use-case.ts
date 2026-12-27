import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import type { ContractReviewPeriodNotices } from '../../types/contract-review'
import type { ContractWorkflowRepository } from '../ports/contract-workflow-repository.port'

export interface ContractExpiryNotifier {
  expiring(contractId: string, daysLeft: number): Promise<void>
}

type LifecycleJobsRepository = Pick<
  ContractWorkflowRepository,
  'closeScheduledExits' | 'expiryNoticesDue' | 'markExpiryNoticeSent'
>

/** Daily work of the contract lifecycle: close agreed exits and warn about contracts about to end. */
export class RunContractLifecycleJobsUseCase {
  constructor(
    private readonly repository: LifecycleJobsRepository,
    private readonly notifier: ContractExpiryNotifier,
    private readonly failures: FailureReporter,
    private readonly reviewPeriods?: ContractReviewPeriodNotices,
  ) {}

  async execute(now: Date) {
    const today = calendarDateInTimeZone(now)
    const closedContracts = await this.repository.closeScheduledExits(today)
    let notices = 0
    for (const notice of await this.repository.expiryNoticesDue(today)) {
      try {
        // Claimed first so two overlapping runs never warn twice; a failed send is reported.
        if (!(await this.repository.markExpiryNoticeSent(notice))) continue
        await this.notifier.expiring(notice.contractId, notice.daysBefore)
        notices += 1
      } catch (error) {
        this.failures.report({ module: 'contracts', operation: 'expiry_notice', error })
      }
    }
    if (!this.reviewPeriods) return { closedContracts, notices }
    return {
      closedContracts,
      notices,
      reviewNotices: await this.reviewPeriods.notifyOpenPeriods(now),
    }
  }
}
