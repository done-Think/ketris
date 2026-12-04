// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

import { FaceCheckError } from '../http/errors'

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  execute: vi.fn(),
  report: vi.fn(),
}))
vi.mock('@server/db/prisma', () => ({
  prisma: { faceCheckSession: { findMany: mocks.findMany } },
}))
vi.mock('../require-face-check-actor', () => ({ resolveFaceCheckActor: async () => ({}) }))
vi.mock('../container', () => ({
  faceCheckContainer: async () => ({ analyzeSessionUseCase: { execute: mocks.execute } }),
}))
vi.mock('../http/telemetry', () => ({ reportFaceCheckFailure: mocks.report }))

import { processPendingFaceCheckAnalyses } from '../analysis-jobs'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findMany.mockResolvedValue([
    { id: 'session-1', tenantId: 'tenant-1', requestedById: 'user-1' },
    { id: 'session-2', tenantId: 'tenant-1', requestedById: 'user-1' },
  ])
})

it('reports each failed analysis and keeps processing the next sessions', async () => {
  const failure = new FaceCheckError('STORAGE_UNAVAILABLE', 503)
  mocks.execute.mockRejectedValueOnce(failure).mockResolvedValueOnce(undefined)

  expect(await processPendingFaceCheckAnalyses()).toEqual({ processed: 1, failed: 1 })
  expect(mocks.report).toHaveBeenCalledTimes(1)
  expect(mocks.report).toHaveBeenCalledWith('analysis_job', failure)
})

it('does not report when every analysis completes', async () => {
  mocks.execute.mockResolvedValue(undefined)

  expect(await processPendingFaceCheckAnalyses()).toEqual({ processed: 2, failed: 0 })
  expect(mocks.report).not.toHaveBeenCalled()
})
