import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import { instagramFailureDetails } from '../../domain/errors'
import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { InstagramMedia } from '../ports/instagram-api.port'

export class DeleteInstagramDataUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly media: InstagramMedia,
    private readonly failures: FailureReporter,
  ) {}

  async execute(oauthUserId: string, deadline?: number) {
    const request = await this.repository.requestDeletion(oauthUserId)
    try {
      await this.media.remove(request.preparedKeys, deadline)
      for (const prefix of request.prefixes) await this.media.removePrefix(prefix, deadline)
      await this.repository.deleteByOAuthUser(oauthUserId)
    } catch (error) {
      this.failures.report({
        module: 'instagram',
        operation: 'data_deletion',
        error,
        details: instagramFailureDetails(error),
      })
    }
    return request.code
  }
}
