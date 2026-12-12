import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { prisma } from '@server/db/prisma'
import { publication, requestId } from '../fixtures/instagram'
import { runTransactionsInline } from '../fixtures/prisma-transaction'

const db = vi.hoisted(() => ({ upsert: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() }))
vi.mock('@server/db/prisma', async () => {
  const { transactionalPrismaMock } = await import('../fixtures/prisma-transaction')
  return { prisma: transactionalPrismaMock({ instagramPublication: db }) }
})
const repository = new PrismaInstagramRepository()
const published = () => ({
  ...publication(),
  imageCrops: [],
  status: 'PUBLISHED' as const,
  mediaId: 'old-media',
  lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE',
})
const input = () => {
  const {
    tenantId,
    propertyId,
    accountId,
    oauthUserId,
    connectionRevision,
    requestedBy,
    dedupeKey,
    caption,
    imageUrls,
  } = publication()
  return {
    tenantId,
    propertyId,
    accountId,
    oauthUserId,
    connectionRevision,
    requestedBy,
    dedupeKey,
    requestId,
    caption,
    imageUrls,
    imageCrops: [{ url: imageUrls[0], x: 1, y: 0.25, zoom: 2, aspectRatio: 1.5 }],
  }
}
beforeEach(() => {
  vi.resetAllMocks()
  runTransactionsInline(prisma)
  db.upsert.mockResolvedValue(published())
  db.updateMany.mockResolvedValue({ count: 1 })
  db.findUniqueOrThrow.mockResolvedValue({
    ...publication(),
    imageCrops: input().imageCrops,
    status: 'QUEUED',
  })
})

describe('Publication reconciliation persistence guards', () => {
  it('requires a fresh check of the exact missing media before resetting a published row', async () => {
    await repository.enqueue(input())
    await repository.enqueue(input(), 'different-media')
    expect(db.updateMany).not.toHaveBeenCalled()
    const queued = await repository.enqueue(input(), 'old-media')
    expect(queued.imageCrops).toEqual(input().imageCrops)
    expect(db.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            {
              status: 'PUBLISHED',
              lastErrorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE',
              mediaId: 'old-media',
            },
          ]),
        }),
        data: expect.objectContaining({
          status: 'QUEUED',
          imageCrops: input().imageCrops,
          mediaId: null,
          permalink: null,
          containerId: null,
          createdAt: expect.any(Date),
          leaseToken: null,
          lockedUntil: null,
        }),
      }),
    )
  })
  it('does not reset an accessible or uncertain published row', async () => {
    for (const lastErrorCode of [null, 'INSTAGRAM_CHECK_FAILED', 'INSTAGRAM_CHECK_PENDING']) {
      db.upsert.mockResolvedValue({ ...published(), lastErrorCode })
      await repository.enqueue(input(), 'old-media')
    }
    expect(db.updateMany).not.toHaveBeenCalled()
  })

  it('retains previous media references when queuing a fresh attempt', async () => {
    const oldKeys = ['properties/tenant-a/instagram/job-1/0.jpg']
    db.upsert.mockResolvedValue({ ...published(), preparedKeys: oldKeys, createdAt: new Date(0) })
    const before = Date.now()
    await repository.enqueue(input(), 'old-media')
    const reset = db.updateMany.mock.calls[0][0].data
    expect(reset).not.toHaveProperty('preparedKeys')
    expect(reset.createdAt.getTime()).toBeGreaterThanOrEqual(before)
  })

  it.each(['INSTAGRAM_CHECK_FAILED', 'INSTAGRAM_RECONNECT_REQUIRED', null])(
    'does not erase the permalink without a confirmed removal: %s',
    async (errorCode) => {
      await repository.finishPublicationCheck(
        { ...published(), leaseToken: 'check-lease' },
        errorCode,
        null,
      )
      expect(db.updateMany.mock.calls[0][0].data).not.toHaveProperty('permalink')
    },
  )

  it('erases the permalink only after confirming missing media', async () => {
    await repository.finishPublicationCheck(
      { ...published(), leaseToken: 'check-lease' },
      'INSTAGRAM_MEDIA_UNAVAILABLE',
      null,
    )
    expect(db.updateMany.mock.calls[0][0].data).toMatchObject({ permalink: null })
  })
  it('throttles checks across requests and processes using a conditional lease', async () => {
    const job = published()
    const claimed = await repository.claimPublicationCheck(job)
    expect(claimed?.leaseToken).toBeTruthy()
    expect(db.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: job.id,
        tenantId: job.tenantId,
        requestedBy: job.requestedBy,
        status: 'PUBLISHED',
        mediaId: 'old-media',
        nextAttemptAt: { lte: expect.any(Date) },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: expect.any(Date) } }],
      }),
      data: expect.objectContaining({
        leaseToken: claimed?.leaseToken,
        nextAttemptAt: expect.any(Date),
        lockedUntil: expect.any(Date),
        lastErrorCode: 'INSTAGRAM_CHECK_PENDING',
      }),
    })
    db.updateMany.mockResolvedValue({ count: 0 })
    expect(await repository.claimPublicationCheck(job)).toBeNull()
  })
  it('prevents a delayed check from modifying a new publication or another lease', async () => {
    const job = { ...published(), leaseToken: 'check-lease' }
    await repository.finishPublicationCheck(job, null, 'https://www.instagram.com/p/live/')
    expect(db.updateMany).toHaveBeenCalledWith({
      where: {
        id: job.id,
        tenantId: job.tenantId,
        requestedBy: job.requestedBy,
        accountId: job.accountId,
        mediaId: 'old-media',
        status: 'PUBLISHED',
        leaseToken: 'check-lease',
      },
      data: {
        lastErrorCode: null,
        permalink: 'https://www.instagram.com/p/live/',
        leaseToken: null,
        lockedUntil: null,
      },
    })
  })
})
