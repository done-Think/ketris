import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { QueueInstagramPublicationUseCase } from '../../application/use-cases/queue-instagram-publication.use-case'
import { ProcessInstagramPublicationUseCase } from '../../application/use-cases/process-instagram-publication.use-case'
import {
  actor,
  connection,
  dependencies,
  publication,
  previousRequestId,
  requestId,
} from '../fixtures/instagram'
import { createInstagramProperty, createInstagramUser } from '../fixtures/instagram-records'

const tenantId = `instagram-repost-${randomUUID()}`
beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Repost concurrency', slug: tenantId } })
})
afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { id: tenantId } })
})

async function previousPublication() {
  const repository = new PrismaInstagramRepository()
  const d = dependencies()
  const user = { ...actor, tenantId, id: await createInstagramUser(tenantId) }
  const propertyId = await createInstagramProperty(tenantId, user.id)
  const current = {
    ...connection(),
    tenantId,
    connectedBy: user.id,
    accountId: randomUUID(),
    oauthUserId: randomUUID(),
  }
  await repository.saveConnection(current)
  vi.spyOn(repository, 'actor').mockResolvedValue(user)
  vi.spyOn(repository, 'property').mockResolvedValue({
    id: propertyId,
    tenantId,
    responsibleId: user.id,
    ownerId: user.id,
    status: 'PUBLISHED',
    mediaUrls: publication().imageUrls,
  })
  const input = {
    tenantId,
    propertyId,
    accountId: current.accountId,
    oauthUserId: current.oauthUserId,
    connectionRevision: current.revision,
    requestedBy: user.id,
    dedupeKey: d.vault.digest(JSON.stringify([tenantId, propertyId, current.accountId])),
    requestId: previousRequestId,
    caption: 'Original publication',
    imageUrls: publication().imageUrls,
  }
  const queued = await repository.enqueue(input)
  const oldKeys = [0, 1].map(
    (index) => `properties/${tenantId}/instagram/${queued.id}/${index}.jpg`,
  )
  await prisma.instagramPublication.update({
    where: { id: queued.id },
    data: {
      status: 'PUBLISHED',
      lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE',
      mediaId: 'old-media',
      permalink: null,
      createdAt: new Date(Date.now() - 3 * 86400_000),
      preparedKeys: oldKeys,
    },
  })
  d.api.checkPublication.mockResolvedValue({ available: false, permalink: null })
  const queue = new QueueInstagramPublicationUseCase(repository, d.vault, d.api)
  const process = new ProcessInstagramPublicationUseCase(
    repository,
    d.api,
    d.vault,
    d.media,
    d.failures,
  )
  return { ...d, repository, input, oldKeys, user, queue, process, jobId: queued.id }
}

describe('Reviewed reposting with a real PostgreSQL repository', () => {
  it('queues concurrent reposts once and lets only one worker remove old copies and publish', async () => {
    const d = await previousPublication()
    const before = Date.now()
    const jobs = await Promise.all(
      ['First review', 'Second review'].map((caption) =>
        d.queue.execute(d.user, d.input.propertyId, {
          caption,
          imageUrls: d.input.imageUrls,
          requestId: randomUUID(),
        }),
      ),
    )
    expect(new Set(jobs.map((job) => job.id)).size).toBe(1)
    expect(jobs.every((job) => job.status === 'QUEUED')).toBe(true)
    expect(jobs[0].createdAt.getTime()).toBeGreaterThanOrEqual(before)
    expect(jobs[0].preparedKeys).toEqual(d.oldKeys)
    expect(
      await prisma.instagramPublication.count({
        where: { tenantId, dedupeKey: d.input.dedupeKey },
      }),
    ).toBe(1)

    const processed = await Promise.all([d.process.execute(d.jobId), d.process.execute(d.jobId)])
    expect(processed.filter(Boolean)).toHaveLength(1)
    expect(d.media.remove).toHaveBeenCalledOnce()
    expect(d.media.remove).toHaveBeenCalledWith(d.oldKeys)
    expect(d.media.remove.mock.invocationCallOrder[0]).toBeLessThan(
      d.media.prepare.mock.invocationCallOrder[0],
    )
    expect(d.api.publish).toHaveBeenCalledOnce()
    expect((await d.repository.publication(d.jobId))?.status).toBe('PUBLISHED')
  })

  it('verifies a fresh uncertain repost even when the original publication was older than 24 hours', async () => {
    const d = await previousPublication()
    await d.queue.execute(d.user, d.input.propertyId, {
      caption: 'Reviewed again',
      imageUrls: d.input.imageUrls,
      requestId,
    })
    d.api.publish.mockRejectedValueOnce(new Error('publish response lost'))
    await d.process.execute(d.jobId)
    expect((await d.repository.publication(d.jobId))?.status).toBe('VERIFYING')

    await prisma.instagramPublication.update({
      where: { id: d.jobId },
      data: { nextAttemptAt: new Date(0) },
    })
    d.api.containerStatus.mockResolvedValueOnce('IN_PROGRESS')
    await d.process.execute(d.jobId)
    expect((await d.repository.publication(d.jobId))?.status).toBe('VERIFYING')
    expect(d.api.publish).toHaveBeenCalledOnce()
  })

  it('keeps the old keys in the database if deletion fails and retries cleanup before preparing', async () => {
    const d = await previousPublication()
    await d.queue.execute(d.user, d.input.propertyId, {
      caption: 'Reviewed again',
      imageUrls: d.input.imageUrls,
      requestId,
    })
    d.media.remove.mockRejectedValueOnce(new Error('storage denied'))
    await d.process.execute(d.jobId)
    const failed = await d.repository.publication(d.jobId)
    expect(failed?.status).toBe('FAILED')
    expect(failed?.preparedKeys).toEqual(d.oldKeys)
    expect(d.media.prepare).not.toHaveBeenCalled()
    expect(d.api.publish).not.toHaveBeenCalled()

    expect(await d.repository.retry(tenantId, d.user.id, d.jobId, requestId)).toBe(true)
    await d.process.execute(d.jobId)
    expect(d.media.remove).toHaveBeenCalledTimes(2)
    expect(d.api.publish).toHaveBeenCalledOnce()
    expect((await d.repository.publication(d.jobId))?.status).toBe('PUBLISHED')
  })
})
