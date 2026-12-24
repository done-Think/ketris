import { REVIEW_WINDOW_DAYS } from '@server/reviews/public/contract-review-period'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import { contractReviewNoticesDue } from '../../domain/contract-review-policy'
import type {
  ContractReviewNotifier,
  ContractReviewPeriodNotices,
} from '../../types/contract-review'
import type { ContractReviewRepository } from '../ports/contract-review-repository.port'

const DAY_MS = 24 * 60 * 60 * 1000

export class NotifyContractReviewPeriodsUseCase implements ContractReviewPeriodNotices {
  constructor(
    private readonly repository: Pick<
      ContractReviewRepository,
      'listNoticeCandidates' | 'claimNotice'
    >,
    private readonly notifier: ContractReviewNotifier,
    private readonly failures: FailureReporter,
  ) {}

  async notifyOpenPeriods(now: Date): Promise<number> {
    const closedSince = new Date(now.getTime() - (REVIEW_WINDOW_DAYS + 1) * DAY_MS)
    const due = contractReviewNoticesDue(
      await this.repository.listNoticeCandidates(closedSince),
      now,
    )
    let sent = 0
    for (const notice of due) {
      try {
        if (!(await this.repository.claimNotice(notice))) continue
        await this.notifier.reviewOpen(notice)
        sent += 1
      } catch (error) {
        this.failures.report({ module: 'contracts', operation: 'review_notice', error })
      }
    }
    return sent
  }
}
