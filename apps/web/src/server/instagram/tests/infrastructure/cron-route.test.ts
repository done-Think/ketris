import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/cron/instagram/route'
import { configureInstagramTestEnv } from '../fixtures/environment'

const mocks = vi.hoisted(() => ({ maintenance: vi.fn() }))
vi.mock('@server/instagram/container', () => ({
  instagramContainer: { maintenance: { execute: mocks.maintenance } },
}))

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
})
afterEach(() => vi.unstubAllEnvs())

describe('Daily Instagram scheduler', () => {
  it('rejects a call without the scheduler secret', async () => {
    const response = await GET(cronRequest('wrong'))
    expect(response.status).toBe(401)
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
      skipped: true,
    })
    expect(mocks.maintenance).not.toHaveBeenCalled()
  })
})
