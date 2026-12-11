import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import { instagramDeletionsPerRun } from '../../domain/deletion-policy'
import { InstagramError, instagramFailureDetails } from '../../domain/errors'
import type { InstagramDeletionRequest, InstagramDeletionSweepResult } from '../../types/instagram'
import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { InstagramMedia } from '../ports/instagram-api.port'

export class SweepInstagramDeletionsUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly media: InstagramMedia,
    private readonly failures: FailureReporter,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(deadline: number): Promise<InstagramDeletionSweepResult> {
    let completed = 0
    let failed = 0
    for (let index = 0; index < instagramDeletionsPerRun && this.now() < deadline; index++) {
      const request = await this.repository.claimDeletion()
      if (!request) break
      try {
        await this.sweep(request, deadline)
        completed++
      } catch (error) {
        if (this.now() >= deadline) {
          await this.repository.releaseDeletion(request)
          break
        }
        if (error instanceof InstagramError && error.code === 'INSTAGRAM_LEASE_LOST') {
          await this.repository.releaseDeletion(request)
          continue
        }
        failed++
        this.failures.report({
          module: 'instagram',
          operation: 'deletion_sweep',
          error,
          details: { ...instagramFailureDetails(error), attempt: index + 1 },
        })
        await this.repository.failDeletion(
          request,
          error instanceof InstagramError ? error.code : 'INSTAGRAM_DELETION_INCOMPLETE',
        )
      }
    }
    await this.repository.purgeCompletedDeletions()
    return { completed, failed }
  }

  private async sweep(request: InstagramDeletionRequest, deadline: number) {
    if (!request.oauthUserId)
      throw new InstagramError('INSTAGRAM_DELETION_INCOMPLETE', undefined, 503)
    await this.repository.fenceDeletion(request.oauthUserId)
    await this.media.remove(request.preparedKeys, deadline)
    for (const prefix of request.prefixes) await this.media.removePrefix(prefix, deadline)
    await this.repository.deleteByOAuthUser(request.oauthUserId)
    await this.repository.completeDeletion(request)
  }
}
