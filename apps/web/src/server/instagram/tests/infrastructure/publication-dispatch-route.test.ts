import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as queuePublication } from '@/app/api/instagram/properties/[propertyId]/publications/route'
import { POST as retryPublication } from '@/app/api/instagram/publications/[id]/retry/route'
import { actor, publication, requestId } from '../fixtures/instagram'
import { configureInstagramTestEnv } from '../fixtures/environment'

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  actor: vi.fn(),
  queue: vi.fn(),
  retry: vi.fn(),
  process: vi.fn(),
  report: vi.fn(),
}))
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: mocks.after,
}))
vi.mock('@server/instagram/http/auth', () => ({ instagramActor: mocks.actor }))
vi.mock('@server/instagram/http/report-failure', () => ({ reportInstagramFailure: mocks.report }))
vi.mock('@server/instagram/container', () => ({
  instagramContainer: {
    queue: { execute: mocks.queue },
    retry: { execute: mocks.retry },
    process: { execute: mocks.process },
  },
}))

beforeEach(() => {
  vi.resetAllMocks()
  configureInstagramTestEnv()
  mocks.actor.mockResolvedValue(actor)
  mocks.queue.mockResolvedValue(publication())
  mocks.retry.mockResolvedValue(undefined)
})
afterEach(() => vi.unstubAllEnvs())

describe('Instagram publication dispatch after the response', () => {
  it('reports a failed dispatch of a queued publication', async () => {
    const response = await queuePublication(
      new NextRequest('https://ketris.example/api/instagram/properties/property-a/publications', {
        method: 'POST',
        body: JSON.stringify({
          caption: 'Apartment',
          imageUrls: publication().imageUrls,
          requestId,
        }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ propertyId: 'property-a' }) },
    )
    expect(response.status).toBe(202)
    expect(mocks.after).toHaveBeenCalledOnce()

    const failure = new Error('claim failed')
    mocks.process.mockRejectedValue(failure)
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined()
    expect(mocks.process).toHaveBeenCalledWith('job-1', expect.anything())
    expect(mocks.report).toHaveBeenCalledWith('publication_dispatch', failure)
  })

  it('reports a failed dispatch of a retried publication', async () => {
    const response = await retryPublication(
      new NextRequest('https://ketris.example/api/instagram/publications/job-1/retry', {
        method: 'POST',
        body: JSON.stringify({ requestId }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'job-1' }) },
    )
    expect(response.status).toBe(202)
    expect(mocks.retry).toHaveBeenCalledWith(expect.anything(), 'job-1', requestId)

    const failure = new Error('claim failed')
    mocks.process.mockRejectedValue(failure)
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined()
    expect(mocks.report).toHaveBeenCalledWith('publication_retry', failure)
  })

  it('does not report a dispatch that succeeds', async () => {
    await retryPublication(
      new NextRequest('https://ketris.example/api/instagram/publications/job-1/retry', {
        method: 'POST',
        body: JSON.stringify({ requestId }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'job-1' }) },
    )
    mocks.process.mockResolvedValue(true)
    await mocks.after.mock.calls[0][0]()
    expect(mocks.report).not.toHaveBeenCalled()
  })

  it('rejects a retry without a request identifier', async () => {
    const response = await retryPublication(
      new NextRequest('https://ketris.example/api/instagram/publications/job-1/retry', {
        method: 'POST',
        body: JSON.stringify({}),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'job-1' }) },
    )
    expect(response.status).toBe(400)
    expect(mocks.retry).not.toHaveBeenCalled()
  })
})
