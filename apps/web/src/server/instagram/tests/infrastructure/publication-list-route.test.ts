import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/instagram/properties/[propertyId]/publications/route'
import { actor, publication } from '../fixtures/instagram'
import { configureInstagramTestEnv } from '../fixtures/environment'

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  actor: vi.fn(),
  list: vi.fn(),
  check: vi.fn(),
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
    list: { execute: mocks.list },
    checkPublications: { execute: mocks.check },
  },
}))

beforeEach(() => {
  vi.resetAllMocks()
  configureInstagramTestEnv()
  mocks.actor.mockResolvedValue(actor)
  mocks.list.mockResolvedValue([publication()])
})
afterEach(() => vi.unstubAllEnvs())

describe('Instagram publication listing response', () => {
  it('responds with persisted data before scheduling the remote check', async () => {
    const response = await GET(
      new NextRequest('https://ketris.example/api/instagram/properties/property-a/publications'),
      { params: Promise.resolve({ propertyId: 'property-a' }) },
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect((await response.json()).publications[0].id).toBe('job-1')
    expect(mocks.check).not.toHaveBeenCalled()
    expect(mocks.after).toHaveBeenCalledOnce()

    const failure = new Error('remote check failed')
    mocks.check.mockRejectedValue(failure)
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined()
    expect(mocks.check).toHaveBeenCalledWith(actor, 'property-a')
    expect(mocks.report).toHaveBeenCalledWith('publication_check', failure)
  })

  it('does not schedule a check after an unauthorized property read', async () => {
    const { InstagramError } = await import('../../domain/errors')
    mocks.list.mockRejectedValue(new InstagramError('INSTAGRAM_PROPERTY_NOT_FOUND', undefined, 404))
    const response = await GET(
      new NextRequest('https://ketris.example/api/instagram/properties/property-a/publications'),
      { params: Promise.resolve({ propertyId: 'property-a' }) },
    )
    expect(response.status).toBe(404)
    expect(mocks.after).not.toHaveBeenCalled()
    expect(mocks.check).not.toHaveBeenCalled()
  })
})
