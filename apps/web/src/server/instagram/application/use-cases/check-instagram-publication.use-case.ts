import { InstagramError } from '../../domain/errors'
import { instagramTokenContext } from '../../domain/token-context'
import type { InstagramConnection, InstagramPublication } from '../../types/instagram'
import type { InstagramApi, InstagramTokenVault } from '../ports/instagram-api.port'
import type { InstagramRepository } from '../ports/instagram-repository.port'

export class CheckInstagramPublicationUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly api: InstagramApi,
    private readonly vault: InstagramTokenVault,
  ) {}

  async execute(job: InstagramPublication, connection: InstagramConnection | null) {
    if (job.status !== 'PUBLISHED' || (connection && job.accountId !== connection.accountId)) return
    const claimed = await this.repository.claimPublicationCheck(job)
    if (!claimed) return
    let errorCode: string | null = null
    let permalink = job.permalink
    try {
      if (!connection || connection.expiresAt.getTime() <= Date.now())
        throw new InstagramError('INSTAGRAM_RECONNECT_REQUIRED')
      if (!job.mediaId) throw new InstagramError('INSTAGRAM_MEDIA_ID_UNAVAILABLE')
      const token = this.vault.decrypt(connection.encryptedToken, instagramTokenContext(connection))
      const result = await this.api.checkPublication(job.accountId, job.mediaId, token)
      errorCode = result.available ? null : 'INSTAGRAM_MEDIA_UNAVAILABLE'
      permalink = result.available ? (result.permalink ?? job.permalink) : null
    } catch (error) {
      errorCode =
        error instanceof InstagramError && error.code === 'INSTAGRAM_RECONNECT_REQUIRED'
          ? error.code
          : 'INSTAGRAM_CHECK_FAILED'
    }
    await this.repository.finishPublicationCheck(claimed, errorCode, permalink)
  }
}
