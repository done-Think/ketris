import { Prisma } from '@prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { connection, publication, requestId } from '../fixtures/instagram'
import { runTransactionsInline } from '../fixtures/prisma-transaction'

vi.mock('@server/db/prisma', async () => {
  const { transactionalPrismaMock } = await import('../fixtures/prisma-transaction')
  return {
    prisma: transactionalPrismaMock({
      instagramPublication: {
        upsert: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        updateMany: vi.fn(),
      },
      instagramConnection: { upsert: vi.fn() },
    }),
  }
})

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

beforeEach(() => {
  vi.resetAllMocks()
  runTransactionsInline(prisma)
})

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
  ])('repeats the guarded write once after a concurrent insertion: %j', async (meta) => {
    vi.mocked(prisma.instagramPublication.upsert)
      .mockRejectedValueOnce(uniqueError(meta))
      .mockResolvedValueOnce(sample)

    expect(await repository.enqueue(sample)).toEqual(sample)
    expect(prisma.$transaction).toHaveBeenCalledTimes(2)
    expect(prisma.instagramPublication.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { dedupeKey: sample.dedupeKey, tenantId: sample.tenantId },
        update: {},
      }),
    )
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it('preserves the requester check after recovering a concurrent insertion', async () => {
    vi.mocked(prisma.instagramPublication.upsert)
      .mockRejectedValueOnce(uniqueError({ target: ['dedupeKey'] }))
      .mockResolvedValueOnce({ ...sample, requestedBy: 'another-owner' })

    await expect(repository.enqueue(sample)).rejects.toMatchObject({
      code: 'INSTAGRAM_ACCOUNT_ALREADY_USED',
    })
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it.each(['FAILED', 'CANCELLED'] as const)(
    'preserves review and retry handling for a recovered %s publication',
    async (status) => {
      vi.mocked(prisma.instagramPublication.upsert)
        .mockRejectedValueOnce(uniqueError({ target: ['dedupeKey'] }))
        .mockResolvedValueOnce({ ...sample, status })
      vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockResolvedValueOnce({
        ...sample,
        caption: 'Reviewed caption',
        status: 'QUEUED',
      })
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
      expect(prisma.instagramPublication.findUniqueOrThrow).toHaveBeenCalledWith({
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
    expect(prisma.instagramPublication.upsert).toHaveBeenCalledOnce()
    expect(prisma.instagramPublication.updateMany).not.toHaveBeenCalled()
  })

  it('propagates a second conflict instead of retrying forever', async () => {
    const conflict = uniqueError({ target: ['dedupeKey'] })
    vi.mocked(prisma.instagramPublication.upsert).mockRejectedValue(conflict)

    await expect(repository.enqueue(sample)).rejects.toBe(conflict)
    expect(prisma.instagramPublication.upsert).toHaveBeenCalledTimes(2)
  })

  it('refuses new work inside the lock while a deletion of the Meta user is pending', async () => {
    runTransactionsInline(prisma, 1)

    await expect(repository.enqueue(sample)).rejects.toMatchObject({
      code: 'INSTAGRAM_DELETION_PENDING',
      status: 409,
    })
    expect(prisma.$executeRaw).toHaveBeenCalledOnce()
    expect(prisma.instagramPublication.upsert).not.toHaveBeenCalled()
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

  it('refuses a late OAuth callback while a deletion of the Meta user is pending', async () => {
    runTransactionsInline(prisma, 1)

    await expect(repository.saveConnection(connection())).rejects.toMatchObject({
      code: 'INSTAGRAM_DELETION_PENDING',
    })
    expect(prisma.instagramConnection.upsert).not.toHaveBeenCalled()
  })
})
