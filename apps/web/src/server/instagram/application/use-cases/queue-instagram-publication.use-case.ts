import { assertInstagramActor, assertInstagramProperty } from '../../domain/access'
import { InstagramError } from '../../domain/errors'
import type { InstagramActor } from '../../types/instagram'
import type { InstagramRepository } from '../ports/instagram-repository.port'
import type { InstagramApi, InstagramTokenVault } from '../ports/instagram-api.port'
import type { InstagramPhotoCrop } from '@shared/types/instagram-crop'
import { isValidInstagramPhotoCrops } from '@shared/utils/instagram-crop'
import { instagramTokenContext } from '../../domain/token-context'

export class QueueInstagramPublicationUseCase {
  constructor(
    private readonly repository: InstagramRepository,
    private readonly vault: InstagramTokenVault,
    private readonly api: InstagramApi,
  ) {}

  async execute(
    actor: InstagramActor,
    propertyId: string,
    caption: string,
    imageUrls: string[],
    imageCrops: InstagramPhotoCrop[] = [],
  ) {
    assertInstagramActor(actor)
    if (!isValidInstagramPhotoCrops(imageUrls, imageCrops))
      throw new InstagramError(
        'INSTAGRAM_INVALID_MEDIA',
        'Revise o enquadramento das fotos selecionadas.',
      )
    if (
      caption.length > 2200 ||
      !imageUrls.length ||
      imageUrls.length > 20 ||
      new Set(imageUrls).size !== imageUrls.length
    ) {
      throw new InstagramError(
        'INSTAGRAM_INVALID_POST',
        'Selecione de 1 a 20 fotos distintas e uma legenda de até 2.200 caracteres.',
      )
    }
    const property = await this.repository.property(actor.tenantId, propertyId)
    assertInstagramProperty(actor, property)
    if (property.status !== 'PUBLISHED')
      throw new InstagramError(
        'INSTAGRAM_PROPERTY_NOT_PUBLISHED',
        'Publique o imóvel no site antes de enviar ao Instagram.',
        409,
      )
    if (imageUrls.some((url) => !property.mediaUrls.includes(url)))
      throw new InstagramError('INSTAGRAM_INVALID_MEDIA', 'Use somente fotos deste imóvel.')
    const connection = await this.repository.connection(actor.tenantId, actor.id)
    if (!connection || connection.expiresAt.getTime() <= Date.now())
      throw new InstagramError(
        'INSTAGRAM_RECONNECT_REQUIRED',
        'Conecte novamente a conta do Instagram.',
        409,
      )
    const dedupeKey = this.vault.digest(
      JSON.stringify([actor.tenantId, propertyId, connection.accountId]),
    )
    const jobs = await this.repository.publications(actor.tenantId, propertyId, actor.id)
    const previous = jobs.find((job) => job.accountId === connection.accountId)
    if (
      previous?.status === 'PUBLISHED' &&
      previous.lastErrorCode === 'INSTAGRAM_MEDIA_UNAVAILABLE'
    ) {
      if (!previous.mediaId) throw new InstagramError('INSTAGRAM_CHECK_FAILED', undefined, 409)
      const token = this.vault.decrypt(connection.encryptedToken, instagramTokenContext(connection))
      const result = await this.api.checkPublication(connection.accountId, previous.mediaId, token)
      if (result.available)
        throw new InstagramError('INSTAGRAM_POST_STILL_AVAILABLE', undefined, 409)
    }
    const input = {
      tenantId: actor.tenantId,
      propertyId,
      accountId: connection.accountId,
      oauthUserId: connection.oauthUserId,
      connectionRevision: connection.revision,
      requestedBy: actor.id,
      dedupeKey,
      caption: caption.trim(),
      imageUrls,
      imageCrops,
    }
    if (
      previous?.status === 'PUBLISHED' &&
      previous.lastErrorCode === 'INSTAGRAM_MEDIA_UNAVAILABLE' &&
      previous.mediaId
    ) {
      const queued = await this.repository.enqueue(input, previous.mediaId)
      if (queued.status === 'PUBLISHED')
        throw new InstagramError('INSTAGRAM_POST_STATE_CHANGED', undefined, 409)
      return queued
    }
    return this.repository.enqueue(input)
  }
}
