import { describe, expect, it } from 'vitest'
import { CheckInstagramPublicationUseCase } from '../../application/use-cases/check-instagram-publication.use-case'
import { CheckPropertyInstagramPublicationsUseCase } from '../../application/use-cases/check-property-instagram-publications.use-case'
import { ListInstagramPublicationsUseCase } from '../../application/use-cases/list-instagram-publications.use-case'
import { QueueInstagramPublicationUseCase } from '../../application/use-cases/queue-instagram-publication.use-case'
import { InstagramError } from '../../domain/errors'
import { actor, connection, dependencies, publication, requestId } from '../fixtures/instagram'

const published = () => ({
  ...publication(),
  status: 'PUBLISHED' as const,
  mediaId: 'media-1',
  permalink: 'https://www.instagram.com/p/example/',
})

describe('Published Instagram media reconciliation', () => {
  it.each([true, false])(
    'records availability %s without changing publication history',
    async (available) => {
      const d = dependencies()
      d.api.checkPublication.mockResolvedValue({
        available,
        permalink: available ? published().permalink : null,
      })
      await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(
        published(),
        connection(),
      )
      expect(d.api.checkPublication).toHaveBeenCalledWith('123', 'media-1', 'private-token')
      expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'PUBLISHED',
          mediaId: 'media-1',
          leaseToken: 'check-lease',
        }),
        available ? null : 'INSTAGRAM_MEDIA_UNAVAILABLE',
        available ? published().permalink : null,
      )
      expect(d.api.publish).not.toHaveBeenCalled()
    },
  )

  it.each([new Error('timeout'), new InstagramError('INSTAGRAM_RECONNECT_REQUIRED')])(
    'does not classify a failed check as removed',
    async (error) => {
      const d = dependencies()
      d.api.checkPublication.mockRejectedValue(error)
      await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(
        published(),
        connection(),
      )
      expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
        expect.anything(),
        error instanceof InstagramError ? error.code : 'INSTAGRAM_CHECK_FAILED',
        published().permalink,
      )
    },
  )

  it('does not contact Meta for an expired connection', async () => {
    const d = dependencies()
    await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(published(), {
      ...connection(),
      expiresAt: new Date(0),
    })
    expect(d.api.checkPublication).not.toHaveBeenCalled()
    expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
      expect.anything(),
      'INSTAGRAM_RECONNECT_REQUIRED',
      published().permalink,
    )
  })

  it('keeps media without a known identifier blocked for reposting', async () => {
    const d = dependencies()
    await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(
      { ...published(), mediaId: null },
      connection(),
    )
    expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
      expect.anything(),
      'INSTAGRAM_CHECK_FAILED',
      published().permalink,
    )
  })

  it('skips another account and pending jobs', async () => {
    const d = dependencies()
    const check = new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault)
    await check.execute(published(), { ...connection(), accountId: 'other' })
    await check.execute(publication(), connection())
    expect(d.repository.claimPublicationCheck).not.toHaveBeenCalled()
    expect(d.api.checkPublication).not.toHaveBeenCalled()
  })

  it('requests reconnection instead of keeping a stale active link after disconnecting', async () => {
    const d = dependencies()
    await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(
      published(),
      null,
    )
    expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
      expect.anything(),
      'INSTAGRAM_RECONNECT_REQUIRED',
      published().permalink,
    )
    expect(d.api.checkPublication).not.toHaveBeenCalled()
  })

  it('uses the persisted throttle and never duplicates an ongoing check', async () => {
    const d = dependencies()
    d.repository.claimPublicationCheck.mockResolvedValue(null)
    await new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault).execute(
      published(),
      connection(),
    )
    expect(d.api.checkPublication).not.toHaveBeenCalled()
    expect(d.repository.finishPublicationCheck).not.toHaveBeenCalled()
  })

  it('only reads persisted state when listing authorized publications', async () => {
    const d = dependencies()
    const job = published()
    d.repository.publications.mockResolvedValue([job])
    const jobs = await new ListInstagramPublicationsUseCase(d.repository).execute(
      actor,
      'property-a',
    )
    expect(jobs).toEqual([job])
    expect(d.repository.publications).toHaveBeenCalledOnce()
    expect(d.repository.connection).not.toHaveBeenCalled()
    expect(d.repository.claimPublicationCheck).not.toHaveBeenCalled()
    expect(d.repository.finishPublicationCheck).not.toHaveBeenCalled()
    expect(d.api.checkPublication).not.toHaveBeenCalled()
  })

  it('checks published media separately after authorizing the property', async () => {
    const d = dependencies()
    d.repository.publications.mockResolvedValue([published()])
    d.api.checkPublication.mockResolvedValue({ available: false, permalink: null })
    const list = new ListInstagramPublicationsUseCase(d.repository)
    const check = new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault)
    await new CheckPropertyInstagramPublicationsUseCase(d.repository, list, check).execute(
      actor,
      'property-a',
    )
    expect(d.repository.property).toHaveBeenCalledWith(actor.tenantId, 'property-a')
    expect(d.repository.finishPublicationCheck).toHaveBeenCalledWith(
      expect.anything(),
      'INSTAGRAM_MEDIA_UNAVAILABLE',
      null,
    )
  })

  it('does not check remote media when the property is inaccessible', async () => {
    const d = dependencies()
    d.repository.property.mockResolvedValue(null)
    const list = new ListInstagramPublicationsUseCase(d.repository)
    const check = new CheckInstagramPublicationUseCase(d.repository, d.api, d.vault)
    await expect(
      new CheckPropertyInstagramPublicationsUseCase(d.repository, list, check).execute(
        actor,
        'property-a',
      ),
    ).rejects.toMatchObject({ status: 404 })
    expect(d.api.checkPublication).not.toHaveBeenCalled()
    expect(d.repository.claimPublicationCheck).not.toHaveBeenCalled()
  })
})

describe('Reviewed Instagram reposting', () => {
  it('reports a changed remote state instead of falsely confirming that a repost was queued', async () => {
    const d = dependencies()
    d.repository.publications.mockResolvedValue([
      { ...published(), lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE' },
    ])
    d.api.checkPublication.mockResolvedValue({ available: false, permalink: null })
    d.repository.enqueue.mockResolvedValue({
      ...published(),
      lastErrorCode: 'INSTAGRAM_CHECK_PENDING',
    })
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Reviewed', imageUrls: publication().imageUrls, requestId },
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_POST_STATE_CHANGED' })
    expect(d.api.publish).not.toHaveBeenCalled()
  })
  it('rechecks unavailable media before authorizing the atomic reset', async () => {
    const d = dependencies()
    d.repository.publications.mockResolvedValue([
      { ...published(), lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE' },
    ])
    d.api.checkPublication.mockResolvedValue({ available: false, permalink: null })
    await new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
      actor,
      'property-a',
      {
        caption: 'Reviewed again',
        imageUrls: publication().imageUrls,
        imageCrops: [{ url: publication().imageUrls[0], x: 1, y: 0.25, zoom: 2, aspectRatio: 1.5 }],
        requestId,
      },
    )
    expect(d.repository.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        caption: 'Reviewed again',
        imageCrops: [{ url: publication().imageUrls[0], x: 1, y: 0.25, zoom: 2, aspectRatio: 1.5 }],
      }),
      'media-1',
    )
    expect(d.api.publish).not.toHaveBeenCalled()
  })

  it('blocks reposting if the old media is accessible again', async () => {
    const d = dependencies()
    d.repository.publications.mockResolvedValue([
      { ...published(), lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE' },
    ])
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Reviewed', imageUrls: publication().imageUrls, requestId },
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_POST_STILL_AVAILABLE' })
    expect(d.repository.enqueue).not.toHaveBeenCalled()
  })

  it('blocks reposting if its final check fails', async () => {
    const d = dependencies()
    d.repository.publications.mockResolvedValue([
      { ...published(), lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE' },
    ])
    d.api.checkPublication.mockRejectedValue(new InstagramError('INSTAGRAM_PROVIDER_UNAVAILABLE'))
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Reviewed', imageUrls: publication().imageUrls, requestId },
      ),
    ).rejects.toThrow()
    expect(d.repository.enqueue).not.toHaveBeenCalled()
  })

  it.each([null, 'INSTAGRAM_CHECK_FAILED', 'INSTAGRAM_RECONNECT_REQUIRED'])(
    'does not authorize a published row reset for %s',
    async (lastErrorCode) => {
      const d = dependencies()
      d.repository.publications.mockResolvedValue([{ ...published(), lastErrorCode }])
      await new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Reviewed', imageUrls: publication().imageUrls, requestId },
      )
      expect(d.repository.enqueue).toHaveBeenCalledWith(expect.anything())
      expect(d.api.checkPublication).not.toHaveBeenCalled()
    },
  )
})
