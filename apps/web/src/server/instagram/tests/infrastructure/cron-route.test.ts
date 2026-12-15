import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/cron/instagram/route'
import { configureInstagramTestEnv } from '../fixtures/environment'

const mocks = vi.hoisted(() => ({ maintenance: vi.fn(), sweep: vi.fn() }))
vi.mock('@server/instagram/container', () => ({
  instagramContainer: {
    maintenance: { execute: mocks.maintenance },
    sweepDeletions: { execute: mocks.sweep },
  },
}))
const noDeletions = { deletionsCompleted: 0, deletionFailures: 0 }

function cronRequest(secret = 'cron-secret') {
  return new NextRequest('https://ketris.example/api/cron/instagram', {
    headers: { authorization: `Bearer ${secret}` },
  })
}

beforeEach(() => {
  configureInstagramTestEnv()
  vi.stubEnv('CRON_SECRET', 'cron-secret')
  mocks.maintenance
    .mockReset()
    .mockResolvedValue({ processed: 0, refreshed: 0, refreshFailures: 0 })
  mocks.sweep.mockReset().mockResolvedValue({ completed: 0, failed: 0 })
})
afterEach(() => vi.unstubAllEnvs())

describe('Daily Instagram scheduler', () => {
  it('rejects a call without the scheduler secret', async () => {
    const response = await GET(cronRequest('wrong'))
    expect(response.status).toBe(401)
    expect(mocks.maintenance).not.toHaveBeenCalled()
  })

  it('rejects every call while the scheduler secret is not configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    for (const authorization of ['Bearer ', 'Bearer undefined', ''])
      expect(
        (
          await GET(
            new NextRequest('https://ketris.example/api/cron/instagram', {
              headers: { authorization },
            }),
          )
        ).status,
      ).toBe(401)
    expect(mocks.sweep).not.toHaveBeenCalled()
    expect(mocks.maintenance).not.toHaveBeenCalled()
  })

  it('returns the run metrics when every renewal succeeds', async () => {
    mocks.maintenance.mockResolvedValue({ processed: 3, refreshed: 2, refreshFailures: 0 })
    const response = await GET(cronRequest())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      processed: 3,
      refreshed: 2,
      refreshFailures: 0,
      ...noDeletions,
      skipped: false,
    })
    expect(mocks.maintenance).toHaveBeenCalledOnce()
  })

  it('fails the run with its metrics when a token renewal fails', async () => {
    mocks.maintenance.mockResolvedValue({ processed: 1, refreshed: 2, refreshFailures: 1 })
    const response = await GET(cronRequest())
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({
      processed: 1,
      refreshed: 2,
      refreshFailures: 1,
      ...noDeletions,
      skipped: false,
    })
  })

  it('succeeds without work while the integration is disabled', async () => {
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')
    const response = await GET(cronRequest())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      processed: 0,
      refreshed: 0,
      refreshFailures: 0,
      ...noDeletions,
      skipped: true,
    })
    expect(mocks.maintenance).not.toHaveBeenCalled()
    expect(mocks.sweep).toHaveBeenCalledOnce()
  })

  it('sweeps due deletions first, within their own budget', async () => {
    vi.useFakeTimers({ now: 1_000_000, toFake: ['Date'] })
    try {
      mocks.sweep.mockResolvedValue({ completed: 2, failed: 0 })
      const response = await GET(cronRequest())
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({ deletionsCompleted: 2, deletionFailures: 0 })
      expect(mocks.sweep).toHaveBeenCalledWith(1_030_000)
      expect(mocks.sweep.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.maintenance.mock.invocationCallOrder[0],
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['true', 'false'])(
    'fails the run when a deletion sweep fails, with the integration enabled=%s',
    async (enabled) => {
      vi.stubEnv('INSTAGRAM_ENABLED', enabled)
      mocks.sweep.mockResolvedValue({ completed: 0, failed: 1 })
      const response = await GET(cronRequest())
      expect(response.status).toBe(500)
      expect(await response.json()).toMatchObject({ deletionFailures: 1 })
    },
  )

  it('does not sweep deletions for a call without the scheduler secret', async () => {
    await GET(cronRequest('wrong'))
    expect(mocks.sweep).not.toHaveBeenCalled()
  })
})
