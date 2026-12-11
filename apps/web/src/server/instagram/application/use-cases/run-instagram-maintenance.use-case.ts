import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import {
  instagramFailureDetails,
  isTransientInstagramFailure,
  shouldReportInstagramFailure,
} from '../../domain/errors'
import type { InstagramMaintenanceResult } from '../../types/instagram'
import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { ProcessInstagramPublicationUseCase } from './process-instagram-publication.use-case'

const jobsBudgetMs = 45_000
const totalBudgetMs = 65_000

export class RunInstagramMaintenanceUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly process: Pick<ProcessInstagramPublicationUseCase, 'execute' | 'refresh'>,
    private readonly failures: FailureReporter,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(): Promise<InstagramMaintenanceResult> {
    const startedAt = this.now()
    let processed = 0
    while (this.now() - startedAt < jobsBudgetMs && (await this.process.execute())) processed++
    let refreshed = 0
    let refreshFailures = 0
    for (const connection of await this.repository.expiringConnections()) {
      if (this.now() - startedAt > totalBudgetMs) break
      try {
        await this.repository.recordRefreshAttempt(connection)
        await this.process.refresh(connection)
        refreshed++
      } catch (error) {
        refreshFailures++
        if (shouldReportInstagramFailure(error, isTransientInstagramFailure(error)))
          this.failures.report({
            module: 'instagram',
            operation: 'token_refresh',
            error,
            details: instagramFailureDetails(error),
          })
      }
    }
    await this.repository.cleanupStates()
    return { processed, refreshed, refreshFailures }
  }
}
