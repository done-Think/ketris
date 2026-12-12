import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectInstagramUseCase } from '../../application/use-cases/connect-instagram.use-case'
import { QueueInstagramPublicationUseCase } from '../../application/use-cases/queue-instagram-publication.use-case'
import { ProcessInstagramPublicationUseCase } from '../../application/use-cases/process-instagram-publication.use-case'
import { InstagramError } from '../../domain/errors'
import {
  actor,
  connection,
  deletionRequest,
  dependencies,
  publication,
  requestId,
} from '../fixtures/instagram'
import { DeleteInstagramDataUseCase } from '../../application/use-cases/delete-instagram-data.use-case'

describe('Instagram repost media cleanup', () => {
  it('removes previous copies under the worker lease before clearing their references or preparing new ones', async () => {
    const d = dependencies()
    const keys = ['properties/tenant-a/instagram/job-1/0.jpg']
    const job = { ...publication(), preparedKeys: keys }
    d.repository.claim.mockResolvedValue(job)
    d.media.remove.mockImplementation(async () => {
      expect(job.preparedKeys).toEqual(keys)
      expect(d.media.prepare).not.toHaveBeenCalled()
    })
    d.media.prepare.mockImplementation(async () => {
      expect(job.preparedKeys).toEqual([])
      return ['new-copy.jpg']
    })

    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute(job.id)

    expect(d.media.remove).toHaveBeenCalledWith(keys)
    expect(d.media.remove.mock.invocationCallOrder[0]).toBeLessThan(
      d.media.prepare.mock.invocationCallOrder[0],
    )
    expect(job.status).toBe('PUBLISHED')
    expect(d.repository.release).toHaveBeenCalledWith(job)
  })

  it('keeps old keys recoverable and stops publishing when storage deletion fails', async () => {
    const d = dependencies()
    const keys = ['properties/tenant-a/instagram/job-1/0.jpg']
    const job = { ...publication(), preparedKeys: keys }
    d.repository.claim.mockResolvedValue(job)
    d.media.remove.mockRejectedValue(new Error('storage denied'))

    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute(job.id)

    expect(job.status).toBe('FAILED')
    expect(job.preparedKeys).toEqual(keys)
    expect(d.repository.patch).not.toHaveBeenCalledWith(job, { preparedKeys: [] })
    expect(d.media.prepare).not.toHaveBeenCalled()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.release).toHaveBeenCalledWith(job)
  })

  it('reuses copies already prepared by the current attempt', async () => {
    const d = dependencies()
    const job = {
      ...publication(),
      status: 'PREPARING' as const,
      preparedKeys: ['current-copy.jpg'],
    }
    d.repository.claim.mockResolvedValue(job)

    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute(job.id)

    expect(d.media.remove).not.toHaveBeenCalled()
    expect(d.media.prepare).not.toHaveBeenCalled()
    expect(d.api.publish).toHaveBeenCalledOnce()
  })
})

describe('Instagram tenant authorization and review', () => {
  it.each(['ADMIN', 'RENTER'] as const)(
    'rejects %s before reading connection data',
    async (role) => {
      const d = dependencies()
      await expect(
        new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
          { ...actor, role: role as typeof actor.role },
          'property-a',
          { caption: 'Caption', imageUrls: ['photo'], requestId },
        ),
      ).rejects.toMatchObject({ status: 403 })
      expect(d.repository.connection).not.toHaveBeenCalled()
    },
  )
  it('reads the property and connection only in the authenticated tenant', async () => {
    const d = dependencies()
    await new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
      actor,
      'property-a',
      { caption: 'Reviewed caption', imageUrls: publication().imageUrls, requestId },
    )
    expect(d.repository.property).toHaveBeenCalledWith('tenant-a', 'property-a')
    expect(d.repository.connection).toHaveBeenCalledWith('tenant-a', actor.id)
    expect(d.repository.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        requestedBy: 'owner-a',
        caption: 'Reviewed caption',
        imageUrls: publication().imageUrls,
      }),
    )
  })
  it('rejects a property from another tenant and never queues it', async () => {
    const d = dependencies()
    d.repository.property.mockResolvedValue(null)
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'other-property',
        { caption: '', imageUrls: ['photo'], requestId },
      ),
    ).rejects.toMatchObject({ status: 404 })
    expect(d.repository.enqueue).not.toHaveBeenCalled()
  })
  it('rejects unrelated photos and unpublished properties', async () => {
    const d = dependencies()
    const useCase = new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api)
    await expect(
      useCase.execute(actor, 'property-a', { caption: '', imageUrls: ['other-photo'], requestId }),
    ).rejects.toMatchObject({
      code: 'INSTAGRAM_INVALID_MEDIA',
    })
    d.repository.property.mockResolvedValue({
      id: 'property-a',
      tenantId: actor.tenantId,
      responsibleId: actor.id,
      ownerId: actor.id,
      status: 'DRAFT',
      mediaUrls: ['photo'],
    })
    await expect(
      useCase.execute(actor, 'property-a', { caption: '', imageUrls: ['photo'], requestId }),
    ).rejects.toMatchObject({
      code: 'INSTAGRAM_PROPERTY_NOT_PUBLISHED',
    })
  })
  it('uses the same deduplication key when a confirmed request is repeated with different text', async () => {
    const d = dependencies()
    const useCase = new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api)
    await useCase.execute(actor, 'property-a', {
      caption: 'First',
      imageUrls: publication().imageUrls,
      requestId,
    })
    await useCase.execute(actor, 'property-a', {
      caption: 'Second',
      imageUrls: publication().imageUrls,
      requestId,
    })
    expect(d.repository.enqueue.mock.calls[0][0].dedupeKey).toBe(
      d.repository.enqueue.mock.calls[1][0].dedupeKey,
    )
  })
  it('rejects expired connections, duplicate photos and too many photos', async () => {
    const d = dependencies()
    const useCase = new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api)
    await expect(
      useCase.execute(actor, 'property-a', { caption: '', imageUrls: ['same', 'same'], requestId }),
    ).rejects.toMatchObject({
      code: 'INSTAGRAM_INVALID_POST',
    })
    await expect(
      useCase.execute(actor, 'property-a', {
        caption: '',
        imageUrls: Array.from({ length: 21 }, (_, i) => String(i)),
        requestId,
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_INVALID_POST' })
    d.repository.connection.mockResolvedValue({ ...connection(), expiresAt: new Date(0) })
    await expect(
      useCase.execute(actor, 'property-a', {
        caption: '',
        imageUrls: publication().imageUrls,
        requestId,
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_RECONNECT_REQUIRED' })
  })
})

describe('Instagram OAuth', () => {
  it.each(['ADMIN', 'RENTER'] as const)(
    'rejects %s before creating or consuming an OAuth state',
    async (role) => {
      const d = dependencies()
      const useCase = new ConnectInstagramUseCase(d.repository, d.api, d.vault)
      await expect(
        useCase.start({ ...actor, role: role as typeof actor.role }),
      ).rejects.toMatchObject({ status: 403 })
      await expect(
        useCase.finish({ ...actor, role: role as typeof actor.role }, 'state', 'verifier', 'code'),
      ).rejects.toMatchObject({ status: 403 })
      expect(d.repository.saveState).not.toHaveBeenCalled()
      expect(d.repository.consumeState).not.toHaveBeenCalled()
      expect(d.api.exchange).not.toHaveBeenCalled()
    },
  )

  it('stores hashes of short-lived state and encrypts the token for the tenant', async () => {
    const d = dependencies()
    const useCase = new ConnectInstagramUseCase(d.repository, d.api, d.vault)
    const start = await useCase.start(actor)
    const state = d.api.authorizeUrl.mock.calls[0][0]
    const saved = d.repository.saveState.mock.calls[0][0]
    expect(saved.hash).not.toBe(state)
    expect(saved.verifierHash).not.toBe(start.verifier)
    expect(saved.tenantId).toBe(actor.tenantId)
    await useCase.finish(actor, state, start.verifier, 'code')
    expect(d.vault.encrypt).toHaveBeenCalledWith(
      'private-token',
      JSON.stringify([actor.tenantId, actor.id, '123']),
    )
    expect(d.repository.saveConnection).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: actor.tenantId, encryptedToken: 'ciphertext' }),
    )
  })
  it('does not exchange a replayed or mismatched state', async () => {
    const d = dependencies()
    d.repository.consumeState.mockResolvedValue(false)
    await expect(
      new ConnectInstagramUseCase(d.repository, d.api, d.vault).finish(
        actor,
        'state',
        'verifier',
        'code',
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_OAUTH_INVALID' })
    expect(d.api.exchange).not.toHaveBeenCalled()
  })
})

describe('Durable Instagram publication', () => {
  it('publishes a carousel in the reviewed order using one parent confirmation', async () => {
    const d = dependencies()
    const job = { ...publication(), imageUrls: ['/first.jpg', '/second.jpg'] }
    d.repository.claim.mockResolvedValue(job)
    d.repository.property.mockResolvedValue({
      id: job.propertyId,
      tenantId: actor.tenantId,
      responsibleId: actor.id,
      ownerId: actor.id,
      status: 'PUBLISHED',
      mediaUrls: job.imageUrls,
    })
    d.media.prepare.mockResolvedValue(['first-prepared.jpg', 'second-prepared.jpg'])
    d.api.createImage.mockResolvedValueOnce('first-child').mockResolvedValueOnce('second-child')
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.createCarousel).toHaveBeenCalledWith(
      '123',
      'private-token',
      ['first-child', 'second-child'],
      job.caption,
    )
    expect(d.api.publish).toHaveBeenCalledOnce()
    expect(d.api.publish).toHaveBeenCalledWith('123', 'private-token', 'carousel-1')
  })
  it('blocks an uncertain submission after bounded status checks without publishing again', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue({
      ...publication(),
      attempts: 6,
      status: 'VERIFYING',
      containerId: 'container-1',
    })
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'BLOCKED' }),
    )
  })
  it('rechecks site publication immediately before confirming the Instagram post', async () => {
    const d = dependencies()
    d.repository.property
      .mockResolvedValueOnce({
        id: 'property-a',
        tenantId: actor.tenantId,
        responsibleId: actor.id,
        ownerId: actor.id,
        status: 'PUBLISHED',
        mediaUrls: publication().imageUrls,
      })
      .mockResolvedValueOnce({
        id: 'property-a',
        tenantId: actor.tenantId,
        responsibleId: actor.id,
        ownerId: actor.id,
        status: 'DRAFT',
        mediaUrls: publication().imageUrls,
      })
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
  })
  it('persists the container and publishing state before sending the confirmation', async () => {
    const d = dependencies()
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    const publishing = d.repository.patch.mock.calls.findIndex(
      ([, patch]) => patch.status === 'PUBLISHING',
    )
    expect(publishing).toBeGreaterThan(-1)
    expect(d.repository.patch.mock.invocationCallOrder[publishing]).toBeLessThan(
      d.api.publish.mock.invocationCallOrder[0],
    )
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'PUBLISHED', mediaId: 'media-1' }),
    )
  })
  it('checks an uncertain submission without publishing it again', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue({
      ...publication(),
      status: 'PUBLISHING',
      containerId: 'container-1',
    })
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'VERIFYING' }),
    )
  })
  it('recognizes a remotely published container after a lost response', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue({
      ...publication(),
      status: 'VERIFYING',
      containerId: 'container-1',
    })
    d.api.containerStatus.mockResolvedValue('PUBLISHED')
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'PUBLISHED' }),
    )
  })
  it('leaves the site property published when Instagram fails', async () => {
    const d = dependencies()
    const property = {
      id: 'property-a',
      tenantId: actor.tenantId,
      responsibleId: actor.id,
      ownerId: actor.id,
      status: 'PUBLISHED',
      mediaUrls: publication().imageUrls,
    }
    d.repository.property.mockResolvedValue(property)
    d.api.createImage.mockRejectedValue(new Error('upstream failure'))
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(property.status).toBe('PUBLISHED')
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'FAILED', lastErrorCode: 'INSTAGRAM_PROCESSING_FAILED' }),
    )
  })
  it('treats a publish timeout as uncertain and releases the lease', async () => {
    const d = dependencies()
    d.api.publish.mockRejectedValue(new Error('timeout'))
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'VERIFYING' }),
    )
    expect(d.repository.release).toHaveBeenCalledOnce()
  })
  it('does nothing when another worker already owns the job', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue(null)
    await expect(
      new ProcessInstagramPublicationUseCase(
        d.repository,
        d.api,
        d.vault,
        d.media,
        d.failures,
      ).execute(),
    ).resolves.toBe(false)
    expect(d.api.createImage).not.toHaveBeenCalled()
  })
  it('cancels a job when its connection was replaced', async () => {
    const d = dependencies()
    d.repository.connection.mockResolvedValue({ ...connection(), revision: 'new-connection' })
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'CANCELLED' }),
    )
  })
  describe('while the request waits for Meta to process the photos', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
    afterEach(() => vi.useRealTimers())
    const passTime = vi.fn(async (ms: number) => {
      vi.setSystemTime(Date.now() + ms)
    })

    it('publishes in the same run once Meta finishes', async () => {
      const d = dependencies()
      passTime.mockClear()
      d.api.containerStatus
        .mockResolvedValueOnce('IN_PROGRESS')
        .mockResolvedValueOnce('IN_PROGRESS')
        .mockResolvedValueOnce('FINISHED')
      const result = await new ProcessInstagramPublicationUseCase(
        d.repository,
        d.api,
        d.vault,
        d.media,
        d.failures,
        passTime,
      ).execute('job-1', { waitForMediaMs: 60_000 })
      expect(result).toBe(true)
      expect(passTime).toHaveBeenCalledTimes(2)
      expect(d.api.publish).toHaveBeenCalledOnce()
      expect(d.repository.release).toHaveBeenCalledOnce()
    })

    it('hands the job to the scheduler when Meta is still processing after the wait', async () => {
      const d = dependencies()
      passTime.mockClear()
      d.api.containerStatus.mockResolvedValue('IN_PROGRESS')
      await new ProcessInstagramPublicationUseCase(
        d.repository,
        d.api,
        d.vault,
        d.media,
        d.failures,
        passTime,
      ).execute('job-1', { waitForMediaMs: 12_000 })
      expect(passTime).toHaveBeenCalledTimes(2)
      expect(d.api.publish).not.toHaveBeenCalled()
      expect(d.repository.patch).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ nextAttemptAt: expect.any(Date) }),
      )
    })
  })

  it('waits for media processing without publishing prematurely', async () => {
    const d = dependencies()
    d.api.containerStatus.mockResolvedValue('IN_PROGRESS')
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.api.publish).not.toHaveBeenCalled()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ nextAttemptAt: expect.any(Date) }),
    )
  })
})

describe('Instagram publication failure reporting', () => {
  it('reports a Meta failure that leaves the job failed without automatic recovery', async () => {
    const d = dependencies()
    d.api.createImage.mockRejectedValueOnce(
      new InstagramError('INSTAGRAM_PROVIDER_ERROR', undefined, 502, {
        status: 500,
        code: 2,
        transient: true,
      }),
    )
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'FAILED', lastErrorCode: 'INSTAGRAM_PROVIDER_ERROR' }),
    )
    expect(d.failures.report).toHaveBeenCalledOnce()
    expect(d.failures.report).toHaveBeenCalledWith({
      module: 'instagram',
      operation: 'publication_processing',
      error: expect.any(InstagramError),
      details: {
        providerStatus: 500,
        providerCode: 2,
        providerTransient: true,
        jobStatus: 'PREPARING',
      },
    })
    expect(JSON.stringify(d.failures.report.mock.calls[0][0].details)).not.toContain('token')
  })
  it('reports an unexpected error even when the job will be checked again', async () => {
    const d = dependencies()
    d.api.publish.mockRejectedValueOnce(new Error('Unexpected failure'))
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'VERIFYING' }),
    )
    expect(d.failures.report).toHaveBeenCalledOnce()
  })
  it.each([
    [
      'a Meta failure the scheduler checks again',
      'publish',
      new InstagramError('INSTAGRAM_PROVIDER_ERROR', undefined, 502, { status: 500, code: 2 }),
      'VERIFYING',
    ],
    [
      'a required reconnection',
      'publish',
      new InstagramError('INSTAGRAM_RECONNECT_REQUIRED', undefined, 502, {
        status: 400,
        code: 190,
      }),
      'BLOCKED',
    ],
    [
      'a rejection the user retries',
      'createImage',
      new InstagramError('INSTAGRAM_CONTAINER_REJECTED'),
      'FAILED',
    ],
  ] as const)('does not report %s', async (_, step, error, status) => {
    const d = dependencies()
    d.api[step].mockRejectedValueOnce(error)
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ status, lastErrorCode: error.code }),
    )
    expect(d.failures.report).not.toHaveBeenCalled()
  })
  it.each([
    ['the container status', 'ERROR', 1, 'container_status'],
    ['the attempt limit', 'IN_PROGRESS', 6, 'max_attempts'],
  ] as const)(
    'reports a submission blocked by %s after the automatic checks',
    async (_, containerStatus, attempts, reason) => {
      const d = dependencies()
      d.repository.claim.mockResolvedValue({
        ...publication(),
        attempts,
        status: 'VERIFYING',
        containerId: 'container-1',
      })
      d.api.containerStatus.mockResolvedValue(containerStatus)
      await new ProcessInstagramPublicationUseCase(
        d.repository,
        d.api,
        d.vault,
        d.media,
        d.failures,
      ).execute()
      expect(d.repository.patch).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ status: 'BLOCKED' }),
      )
      expect(d.failures.report).toHaveBeenCalledOnce()
      expect(d.failures.report).toHaveBeenCalledWith({
        module: 'instagram',
        operation: 'publication_verification',
        error: expect.objectContaining({ code: 'INSTAGRAM_CHECK_FAILED' }),
        details: { jobStatus: 'VERIFYING', containerStatus, attempts, reason },
      })
    },
  )
  it('does not report a submission the scheduler checks again', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue({
      ...publication(),
      attempts: 1,
      status: 'VERIFYING',
      containerId: 'container-1',
    })
    d.api.containerStatus.mockResolvedValue('IN_PROGRESS')
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'VERIFYING' }),
    )
    expect(d.failures.report).not.toHaveBeenCalled()
  })
  it('reports when the failed status cannot be stored and still releases the lease', async () => {
    const d = dependencies()
    const writeError = new Error('Database unavailable')
    d.api.createImage.mockRejectedValueOnce(new Error('Provider failed'))
    d.repository.patch.mockImplementation(async (job, patch) => {
      if (patch.status === 'FAILED') throw writeError
      Object.assign(job, patch)
    })
    await expect(
      new ProcessInstagramPublicationUseCase(
        d.repository,
        d.api,
        d.vault,
        d.media,
        d.failures,
      ).execute(),
    ).resolves.toBe(true)
    expect(d.failures.report.mock.calls.map(([failure]) => failure.operation)).toEqual([
      'publication_processing',
      'publication_status_write',
    ])
    expect(d.failures.report).toHaveBeenLastCalledWith(
      expect.objectContaining({ error: writeError }),
    )
    expect(d.repository.release).toHaveBeenCalledOnce()
  })
  it('reports a permalink failure and keeps the publication published', async () => {
    const d = dependencies()
    d.api.permalink.mockRejectedValueOnce(new Error('Permalink unavailable'))
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.repository.patch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'PUBLISHED', mediaId: 'media-1' }),
    )
    expect(d.repository.patch).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'FAILED' }),
    )
    expect(d.failures.report).toHaveBeenCalledOnce()
    expect(d.failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'publication_permalink' }),
    )
  })
})

describe('Instagram data deletion', () => {
  it('records the request before erasing the recorded copies, the job folders and the rows', async () => {
    const d = dependencies()
    const request = deletionRequest()
    const deadline = Date.now() + 60_000

    const code = await new DeleteInstagramDataUseCase(d.repository, d.media, d.failures).execute(
      '456',
      deadline,
    )

    expect(code).toBe(request.code)
    expect(d.repository.requestDeletion).toHaveBeenCalledWith('456')
    expect(d.media.remove).toHaveBeenCalledWith(request.preparedKeys, deadline)
    expect(d.media.removePrefix.mock.calls).toEqual(
      request.prefixes.map((prefix) => [prefix, deadline]),
    )
    const recordedAt = d.repository.requestDeletion.mock.invocationCallOrder[0]
    const deletedAt = d.repository.deleteByOAuthUser.mock.invocationCallOrder[0]
    expect(recordedAt).toBeLessThan(d.media.remove.mock.invocationCallOrder[0])
    expect(d.media.remove.mock.invocationCallOrder[0]).toBeLessThan(deletedAt)
    expect(Math.max(...d.media.removePrefix.mock.invocationCallOrder)).toBeLessThan(deletedAt)
    expect(d.failures.report).not.toHaveBeenCalled()
  })
  it.each(['remove', 'removePrefix'] as const)(
    'keeps the rows and returns the pending code when %s fails in storage',
    async (operation) => {
      const d = dependencies()
      d.media[operation].mockRejectedValue(new Error('storage denied'))

      expect(
        await new DeleteInstagramDataUseCase(d.repository, d.media, d.failures).execute('456'),
      ).toBe(deletionRequest().code)
      expect(d.repository.deleteByOAuthUser).not.toHaveBeenCalled()
      expect(d.failures.report).toHaveBeenCalledWith(
        expect.objectContaining({ module: 'instagram', operation: 'data_deletion' }),
      )
    },
  )
  it('fails without a code when the request cannot be recorded', async () => {
    const d = dependencies()
    d.repository.requestDeletion.mockRejectedValue(new Error('database unavailable'))

    await expect(
      new DeleteInstagramDataUseCase(d.repository, d.media, d.failures).execute('456'),
    ).rejects.toThrow('database unavailable')
    expect(d.media.remove).not.toHaveBeenCalled()
  })
})
