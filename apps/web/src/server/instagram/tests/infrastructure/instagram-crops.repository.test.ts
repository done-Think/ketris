import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { publication, requestId } from '../fixtures/instagram'
import { runTransactionsInline } from '../fixtures/prisma-transaction'

vi.mock('@server/db/prisma', async () => {
  const { transactionalPrismaMock } = await import('../fixtures/prisma-transaction')
  return {
    prisma: transactionalPrismaMock({
      instagramPublication: {
        upsert: vi.fn(),
        updateMany: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
    }),
  }
})

const crop = { url: publication().imageUrls[0], x: 1, y: 0, zoom: 2, aspectRatio: 1.5 }
const repository = new PrismaInstagramRepository()

beforeEach(() => {
  vi.resetAllMocks()
  runTransactionsInline(prisma)
})

describe('Instagram crop persistence contract', () => {
  it('writes the reviewed coordinates to the queued job and reads them back', async () => {
    const sample = { ...publication(), imageCrops: [crop] }
    vi.mocked(prisma.instagramPublication.upsert).mockResolvedValue({
      ...sample,
      nextAttemptAt: new Date(),
      lockedUntil: null,
      updatedAt: new Date(),
    })
    const saved = await repository.enqueue(sample)
    expect(prisma.instagramPublication.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ imageCrops: [crop] }) }),
    )
    expect(saved.imageCrops).toEqual([crop])
  })
  it('replaces crop coordinates while retaining media references for worker cleanup', async () => {
    const sample = {
      ...publication(),
      imageCrops: [],
      status: 'FAILED' as const,
      nextAttemptAt: new Date(),
      lockedUntil: null,
      updatedAt: new Date(),
    }
    vi.mocked(prisma.instagramPublication.upsert).mockResolvedValue(sample)
    vi.mocked(prisma.instagramPublication.updateMany).mockResolvedValue({ count: 1 })
    vi.mocked(prisma.instagramPublication.findUniqueOrThrow).mockResolvedValue({
      ...sample,
      imageCrops: [crop],
      status: 'QUEUED',
    })
    expect(
      (await repository.enqueue({ ...publication(), imageCrops: [crop], requestId })).imageCrops,
    ).toEqual([crop])
    expect(prisma.instagramPublication.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ imageCrops: [crop], createdAt: expect.any(Date) }),
      }),
    )
    expect(
      vi.mocked(prisma.instagramPublication.updateMany).mock.calls[0][0].data,
    ).not.toHaveProperty('preparedKeys')
  })
  it('loads saved coordinates on a background worker lease', async () => {
    const sample = {
      ...publication(),
      imageCrops: [crop],
      nextAttemptAt: new Date(),
      lockedUntil: null,
      updatedAt: new Date(),
    }
    vi.mocked(prisma.instagramPublication.findFirst).mockResolvedValue(sample)
    vi.mocked(prisma.instagramPublication.updateMany).mockResolvedValue({ count: 1 })
    expect((await repository.claim('job-1'))?.imageCrops).toEqual([crop])
  })
})
