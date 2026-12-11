import { Prisma } from '@prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { connection, publication, requestId } from '../fixtures/instagram'

vi.mock('@server/db/prisma', () => ({
  prisma: {
    instagramPublication: {
      upsert: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      updateMany: vi.fn(),
    },
    instagramConnection: { upsert: vi.fn() },
  },
}))

const repository = new PrismaInstagramRepository()
const sample = {
  ...publication(),
  imageCrops: [{ url: publication().imageUrls[0], x: 1, y: 0, zoom: 2, aspectRatio: 1.5 }],
  lockedUntil: null,
  nextAttemptAt: new Date(),
  updatedAt: new Date(),
}

function uniqueError(meta: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '7.9.1',
    meta,
  })
}

beforeEach(() => vi.resetAllMocks())

describe('Instagram publication deduplication recovery', () => {
  it('returns the current publication without queueing it again for a repeated request', async () => {
    vi.mocked(prisma.instagramPublication.upsert).mockResolvedValueOnce({
      ...sample,
      status: 'FAILED',
    })
    expect(await repository.enqueue(sample)).toMatchObject({ id: sample.id, status: 'FAILED' })
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it('stores the request identifier when a new request queues a failed publication again', async () => {
    vi.mocked(prisma.instagramPublication.upsert).mockResolvedValueOnce({
      ...sample,
      status: 'FAILED',
    })
    vi.mocked(prisma.instagramPublication.updateMany).mockResolvedValueOnce({ count: 1 })
    vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockResolvedValueOnce({
      ...sample,
      status: 'QUEUED',
      requestId,
    })
    await repository.enqueue({ ...sample, requestId })
    expect(prisma.instagramPublication.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ requestId, status: 'QUEUED' }) }),
    )
  })

  it.each([
    { target: ['dedupeKey'] },
    {
      driverAdapterError: {
        cause: { kind: 'UniqueConstraintViolation', constraint: { fields: ['"dedupeKey"'] } },
      },
    },
  ])('returns the concurrently inserted publication for a dedupe conflict: %j', async (meta) => {
    vi.mocked(prisma.instagramPublication.upsert).mockRejectedValueOnce(uniqueError(meta))
    vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockResolvedValueOnce(sample)

    expect(await repository.enqueue(sample)).toEqual(sample)
    expect(prisma.instagramPublication.findUniqueOrThrow).toHaveBeenCalledOnce()
    expect(prisma.instagramPublication.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { dedupeKey: sample.dedupeKey, tenantId: sample.tenantId },
    })
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it('preserves the requester check after recovering a concurrent insertion', async () => {
    vi.mocked(prisma.instagramPublication.upsert).mockRejectedValueOnce(
      uniqueError({ target: ['dedupeKey'] }),
    )
    vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockResolvedValueOnce({
      ...sample,
      requestedBy: 'another-owner',
    })

    await expect(repository.enqueue(sample)).rejects.toMatchObject({
      code: 'INSTAGRAM_ACCOUNT_ALREADY_USED',
    })
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it.each(['FAILED', 'CANCELLED'] as const)(
    'preserves review and retry handling for a recovered %s publication',
    async (status) => {
      vi.mocked(prisma.instagramPublication.upsert).mockRejectedValueOnce(
        uniqueError({ target: ['dedupeKey'] }),
      )
      vi.mocked(prisma.instagramPublication.findUniqueOrThrow)
        .mockResolvedValueOnce({ ...sample, status })
        .mockResolvedValueOnce({ ...sample, caption: 'Reviewed caption', status: 'QUEUED' })
      vi.mocked(prisma.instagramPublication.updateMany).mockResolvedValueOnce({ count: 1 })

      expect(
        await repository.enqueue({ ...sample, caption: 'Reviewed caption', requestId }),
      ).toMatchObject({
        caption: 'Reviewed caption',
        status: 'QUEUED',
      })
      expect(prisma.instagramPublication.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: sample.id,
            requestedBy: sample.requestedBy,
            OR: [{ status: { in: ['FAILED', 'CANCELLED'] } }],
          },
          data: expect.objectContaining({
            caption: 'Reviewed caption',
            imageCrops: sample.imageCrops,
            status: 'QUEUED',
            attempts: 0,
            containerId: null,
            createdAt: expect.any(Date),
          }),
        }),
      )
      expect(prisma.instagramPublication.findUniqueOrThrow).toHaveBeenLastCalledWith({
        where: { id: sample.id },
      })
    },
  )

  it.each([
    uniqueError({ target: ['id'] }),
    new Prisma.PrismaClientKnownRequestError('Transaction failed', {
      code: 'P2034',
      clientVersion: '7.9.1',
    }),
    new Error('Database unavailable'),
  ])('propagates unrelated database errors without attempting recovery: %s', async (error) => {
    vi.mocked(prisma.instagramPublication.upsert).mockRejectedValueOnce(error)

    await expect(repository.enqueue(sample)).rejects.toBe(error)
    expect(prisma.instagramPublication.findUniqueOrThrow).not.toHaveBeenCalled()
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it('propagates a failed tenant-scoped recovery without creating or updating another publication', async () => {
    const error = new Error('Publication not found for tenant')
    vi.mocked(prisma.instagramPublication.upsert).mockRejectedValueOnce(
      uniqueError({ target: ['dedupeKey'] }),
    )
    vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockRejectedValueOnce(error)

    await expect(repository.enqueue(sample)).rejects.toBe(error)
    expect(prisma.instagramPublication.upsert).toHaveBeenCalledTimes(1)
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })
})

describe('Instagram connection storage', () => {
  it('maps only a unique constraint conflict to a connection conflict', async () => {
    vi.mocked(prisma.instagramConnection.upsert).mockRejectedValueOnce(
      uniqueError({ target: ['accountId'] }),
    )

    await expect(repository.saveConnection(connection())).rejects.toMatchObject({
      code: 'INSTAGRAM_CONNECTION_CONFLICT',
      status: 409,
    })
  })

  it.each([
    new Prisma.PrismaClientKnownRequestError('Transaction failed', {
      code: 'P2034',
      clientVersion: '7.9.1',
    }),
    new Error('Database unavailable'),
  ])('propagates other database errors instead of reporting a conflict: %s', async (error) => {
    vi.mocked(prisma.instagramConnection.upsert).mockRejectedValueOnce(error)

    await expect(repository.saveConnection(connection())).rejects.toBe(error)
  })
})
